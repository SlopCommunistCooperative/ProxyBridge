mod worker;

use nsh_core::prelude::*;
use pb_engine::profile::{self, Profile};
use worker::Worker;

#[native_module("proxybridge-nsh-native")]
fn native(registry: &mut Registry) {
    registry.class::<Bridge>();
}

fn parse(json: &str) -> Result<Profile, String> {
    serde_json::from_str(json).map_err(|_| "配置格式错误，请检查端口和规则".to_owned())
}

/// One desktop client's session, independent of window visibility.
#[class]
#[derive(Default)]
pub struct Bridge {
    worker: Worker,
}

#[class]
impl Bridge {
    /// Creates a disconnected client.
    pub fn new() -> Self {
        Self::default()
    }

    /// Reads the local profile without connecting to the service.
    pub fn load(&self) -> String {
        match profile::load() {
            Ok(data) => serde_json::json!({
                "profile": data,
                "portable": std::env::current_exe().is_ok_and(|path|
                    path.with_file_name("ProxyBridgeEngine.exe").is_file()),
            }),
            Err(message) => serde_json::json!({ "error": message }),
        }
        .to_string()
    }

    /// Persists a draft. Empty means success.
    pub fn save(&self, json: String) -> String {
        parse(&json)
            .and_then(|p| profile::save(&p))
            .err()
            .unwrap_or_default()
    }

    /// Applies a snapshot on a dedicated thread.
    pub fn start(&mut self, json: String) -> String {
        parse(&json)
            .and_then(|p| self.worker.start(p))
            .err()
            .unwrap_or_default()
    }

    /// Requests pause, resume or stop.
    pub fn command(&self, action: String) -> String {
        self.worker.command(&action).err().unwrap_or_default()
    }

    /// Reads the confirmed phase and consumes pending events and the latest snapshot.
    pub fn poll(&self, watch: bool) -> String {
        self.worker.poll(watch)
    }
}
