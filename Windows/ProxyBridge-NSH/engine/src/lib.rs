mod pipe;
pub mod profile;
mod wire;

use pipe::Control;
use profile::Profile;
use std::collections::HashMap;
use std::sync::mpsc::{Receiver, TryRecvError};
pub use wire::Flow;
use wire::{Op, request};

pub struct Session {
    control: Box<dyn Control>,
    events: Receiver<String>,
    proxies: HashMap<u32, u32>,
    rules: HashMap<u32, u32>,
}

impl Session {
    pub fn connect() -> Result<Self, String> {
        let (control, events) = pipe::connect()?;
        Self::handshake(Box::new(control), pipe::read_events(events)?)
    }

    fn handshake(control: Box<dyn Control>, events: Receiver<String>) -> Result<Self, String> {
        let mut session = Self {
            control,
            events,
            proxies: HashMap::new(),
            rules: HashMap::new(),
        };
        let version = session.call(&request(Op::Hello, &[]))?;
        if version != 6 {
            return Err(format!(
                "服务协议版本为 {version}，需要版本 6（ProxyBridge 4.4.0）"
            ));
        }
        Ok(session)
    }

    fn call(&mut self, message: &[u8]) -> Result<u32, String> {
        wire::response(&self.control.exchange(message)?)
    }

    fn expect(&mut self, op: Op, args: &[u32], expected: u32, reason: &str) -> Result<(), String> {
        if self.call(&request(op, args))? != expected {
            return Err(reason.into());
        }
        Ok(())
    }

    /// One configuration per connection. Drop the session on failure or after stop.
    pub fn start(&mut self, profile: &Profile) -> Result<(), String> {
        profile.validate()?;
        if !self.proxies.is_empty() || !self.rules.is_empty() {
            return Err("请重新连接服务后再启动".into());
        }
        if !profile.rules.iter().any(|rule| rule.enabled) {
            return Err("请至少启用一条规则".into());
        }

        let mut service_ids = HashMap::new();
        for proxy in &profile.proxies {
            let id = self.call(&wire::add_proxy(proxy)?)?;
            if id == 0 || self.proxies.insert(id, proxy.id).is_some() {
                return Err(format!(
                    "服务拒绝代理“{}”，请检查地址及域名解析",
                    proxy.name
                ));
            }
            service_ids.insert(proxy.id, id);
        }
        for rule in profile.rules.iter().filter(|rule| rule.enabled) {
            let proxy = match rule.proxy_id {
                Some(key) => *service_ids.get(&key).ok_or("找不到规则对应的代理")?,
                None => 0,
            };
            let id = self.call(&wire::add_rule(rule, proxy)?)?;
            if id == 0 || self.rules.insert(id, rule.id).is_some() {
                return Err(format!("服务拒绝规则“{}”", rule.name));
            }
        }
        self.expect(Op::TrafficLog, &[1], 0, "无法打开连接日志")?;
        self.expect(Op::Start, &[], 1, "代理引擎启动失败，请检查驱动和端口占用")
    }

    pub fn set_enabled(&mut self, enabled: bool) -> Result<(), String> {
        self.expect(Op::Enabled, &[enabled.into()], 0, "无法切换代理状态")
    }

    pub fn stop(&mut self) -> Result<(), String> {
        self.expect(Op::Stop, &[], 1, "服务未确认引擎停止")
    }

    pub fn flows(&mut self) -> Result<Vec<Flow>, String> {
        let reply = self
            .control
            .exchange(&request(Op::GetFlows, &[wire::MAX_FLOWS]))?;
        let mut flows = wire::flows(&reply)?;
        for flow in &mut flows {
            flow.proxy_id = self.proxies.get(&flow.proxy_id).copied().unwrap_or(0);
            flow.rule_id = self.rules.get(&flow.rule_id).copied().unwrap_or(0);
        }
        Ok(flows)
    }

    pub fn drain(&mut self) -> Result<Vec<String>, String> {
        let mut lines = Vec::new();
        while lines.len() < 128 {
            match self.events.try_recv() {
                Ok(line) => lines.push(line),
                Err(TryRecvError::Empty) => break,
                Err(TryRecvError::Disconnected) => return Err("与代理服务的事件连接已断开".into()),
            }
        }
        Ok(lines)
    }
}

#[cfg(test)]
mod tests;
