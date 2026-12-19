use pb_engine::{Flow, Session, profile::Profile};
use serde::Serialize;
use std::{
    collections::VecDeque,
    sync::{Arc, Mutex, MutexGuard, mpsc},
    thread,
    time::{Duration, Instant},
};

#[derive(Default, Copy, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum Phase {
    #[default]
    Idle,
    Starting,
    Running,
    Pausing,
    Paused,
    Resuming,
    Stopping,
    Failed,
}

#[derive(Default, Serialize)]
struct Update {
    phase: Phase,
    error: Option<String>,
    events: VecDeque<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    flows: Option<Vec<Flow>>,
    #[serde(skip)]
    watch: bool,
}

type Shared = Arc<Mutex<Update>>;

fn lock(shared: &Shared) -> MutexGuard<'_, Update> {
    shared.lock().unwrap_or_else(|err| err.into_inner())
}

enum Control {
    Pause,
    Resume,
    Stop,
}

#[derive(Default)]
pub struct Worker {
    feed: Shared,
    commands: Option<mpsc::Sender<Control>>,
}

impl Worker {
    pub fn start(&mut self, profile: Profile) -> Result<(), String> {
        profile.validate()?;
        if !profile.rules.iter().any(|rule| rule.enabled) {
            return Err("请先启用至少一条分流规则".into());
        }
        let mut update = lock(&self.feed);
        if !matches!(update.phase, Phase::Idle | Phase::Failed) {
            return Err("已有代理会话，请先停止".into());
        }
        let (sender, receiver) = mpsc::channel();
        let feed = self.feed.clone();
        thread::Builder::new()
            .name("proxybridge-session".into())
            .spawn(move || {
                let result = run(profile, receiver, &feed);
                let mut state = lock(&feed);
                state.flows = Some(Vec::new());
                state.error = result.err();
                state.phase = if state.error.is_some() {
                    Phase::Failed
                } else {
                    Phase::Idle
                };
            })
            .map_err(|err| format!("无法创建服务线程：{err}"))?;
        self.commands = Some(sender);
        *update = Update {
            phase: Phase::Starting,
            ..Update::default()
        };
        Ok(())
    }

    pub fn command(&self, action: &str) -> Result<(), String> {
        let mut state = lock(&self.feed);
        let (command, next) = match (state.phase, action) {
            (Phase::Running, "pause") => (Control::Pause, Phase::Pausing),
            (Phase::Paused, "resume") => (Control::Resume, Phase::Resuming),
            (Phase::Running | Phase::Paused, "stop") => (Control::Stop, Phase::Stopping),
            _ => return Err("当前状态不支持此操作".into()),
        };
        self.commands
            .as_ref()
            .ok_or("尚未连接服务")?
            .send(command)
            .map_err(|_| "服务连接已关闭")?;
        state.phase = next;
        Ok(())
    }

    pub fn poll(&self, watch: bool) -> String {
        let mut state = lock(&self.feed);
        state.watch = watch;
        let update = Update {
            phase: state.phase,
            error: state.error.clone(),
            events: std::mem::take(&mut state.events),
            flows: state.flows.take(),
            watch,
        };
        drop(state);
        serde_json::to_string(&update).expect("a feed only contains JSON values")
    }
}

fn run(profile: Profile, commands: mpsc::Receiver<Control>, feed: &Shared) -> Result<(), String> {
    let mut session = Session::connect()?;
    session.start(&profile)?;
    lock(feed).phase = Phase::Running;
    let mut next_snapshot = Instant::now();
    loop {
        match commands.recv_timeout(Duration::from_millis(150)) {
            Ok(Control::Stop) | Err(mpsc::RecvTimeoutError::Disconnected) => return session.stop(),
            Ok(command) => {
                let enabled = matches!(command, Control::Resume);
                session.set_enabled(enabled)?;
                lock(feed).phase = if enabled {
                    Phase::Running
                } else {
                    Phase::Paused
                };
            }
            Err(mpsc::RecvTimeoutError::Timeout) => {}
        }
        let lines = session.drain()?;
        let watch = {
            let mut state = lock(feed);
            state.events.extend(lines);
            let excess = state.events.len().saturating_sub(500);
            state.events.drain(..excess);
            state.watch
        };
        if watch && Instant::now() >= next_snapshot {
            let flows = session.flows()?;
            lock(feed).flows = Some(flows);
            next_snapshot = Instant::now() + Duration::from_secs(1);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_or_idle_operations_never_open_pipes() {
        let mut worker = Worker::default();
        assert!(worker.start(Profile::default()).is_err());
        for action in ["stop", "pause", "resume", "invalid"] {
            assert!(worker.command(action).is_err());
        }
        let idle: serde_json::Value = serde_json::from_str(&worker.poll(true)).unwrap();
        assert_eq!(idle["phase"], "idle");
        assert!(idle["events"].as_array().unwrap().is_empty());
    }
}
