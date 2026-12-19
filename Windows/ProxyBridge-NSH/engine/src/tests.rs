use super::*;
use std::collections::VecDeque;
use std::sync::mpsc::sync_channel;

fn words(nums: &[u32]) -> Vec<u8> {
    nums.iter().flat_map(|n| n.to_le_bytes()).collect()
}

fn string(value: &str) -> Vec<u8> {
    [words(&[value.len() as u32]), value.as_bytes().to_vec()].concat()
}

struct Script(VecDeque<(Vec<u8>, Vec<u8>)>);

impl Control for Script {
    fn exchange(&mut self, command: &[u8]) -> Result<Vec<u8>, String> {
        let (expected, reply) = self.0.pop_front().expect("unexpected request");
        assert_eq!(command, expected);
        Ok(reply)
    }
}

impl Drop for Script {
    fn drop(&mut self) {
        if !std::thread::panicking() {
            assert!(self.0.is_empty(), "missing request");
        }
    }
}

fn setup() -> Profile {
    serde_json::from_value(serde_json::json!({
        "proxies": [{"id": 80, "name": "Local", "kind": "SOCKS5", "host": "127.0.0.1",
                     "port": 1080, "username": "本地", "password": "p", "sendDomain": true}],
        "rules": [
            {"id": 11, "name": "Off", "process": "*", "hosts": "*", "ports": "*",
              "protocol": "TCP", "action": "DIRECT", "proxyId": null, "enabled": false},
            {"id": 12, "name": "Web", "process": "browser.exe", "hosts": "10.0.0.0/8, *.test.com; ::1",
             "ports": "443", "protocol": "BOTH", "action": "PROXY", "proxyId": 80, "enabled": true}
        ]
    })).unwrap()
}

fn add_proxy() -> Vec<u8> {
    [
        words(&[2, 1]),
        string("127.0.0.1"),
        words(&[1080]),
        string("本地"),
        string("p"),
        words(&[1]),
    ]
    .concat()
}

fn snapshot() -> Vec<u8> {
    [
        words(&[
            1,
            3,
            0xffff_ffff,
            211,
            3,
            443,
            7,
            40,
            u32::MAX,
            56,
            2,
            123,
            0,
        ]),
        string("browser.exe"),
        string("api.test.com"),
    ]
    .concat()
}

#[test]
fn apply_and_control_with_service_ids() {
    let rule = [
        words(&[6]),
        string("browser.exe"),
        string("10.0.0.0/8;::1"),
        string("443"),
        string("*.test.com"),
        words(&[2, 0, 7, 0]),
    ]
    .concat();
    let script = Script(VecDeque::from([
        (words(&[1]), words(&[6])),
        (add_proxy(), words(&[7])),
        (rule, words(&[40])),
        (words(&[13, 1]), words(&[0])),
        (words(&[15]), words(&[1])),
        (words(&[17, 0]), words(&[0])),
        (words(&[17, 1]), words(&[0])),
        (words(&[19, 400]), snapshot()),
        (words(&[16]), words(&[1])),
    ]));
    let (tx, rx) = sync_channel(1);
    let mut session = Session::handshake(Box::new(script), rx).unwrap();
    session.start(&setup()).unwrap();
    assert!(session.start(&setup()).is_err());
    session.set_enabled(false).unwrap();
    session.set_enabled(true).unwrap();
    assert!(session.drain().unwrap().is_empty());
    tx.send("ok".into()).unwrap();
    assert_eq!(session.drain().unwrap(), ["ok"]);
    let flows = session.flows().unwrap();
    assert_eq!(
        serde_json::to_value(flows).unwrap(),
        serde_json::json!([{
            "id": "18446744069414584323", "pid": 211, "protocol": "UDP", "port": 443,
            "proxyId": 80, "ruleId": 12, "process": "browser.exe", "host": "api.test.com",
            "ageMs": null, "sent": 8589934648u64, "received": 123
        }])
    );
    session.stop().unwrap();
    drop(tx);
    assert!(session.drain().is_err());
}

#[test]
fn rejection_stops_before_start_and_never_sends_unknown_proxy_ids() {
    let (_, rx) = sync_channel(1);
    let script = Script(VecDeque::from([
        (words(&[1]), words(&[6])),
        (add_proxy(), words(&[0])),
    ]));
    let mut session = Session::handshake(Box::new(script), rx).unwrap();
    let mut missing = setup();
    missing.rules[1].proxy_id = Some(30);
    assert!(session.start(&missing).is_err());
    assert!(session.start(&setup()).is_err());
}

#[test]
fn reject_wrong_version_and_truncated_frames() {
    for reply in [words(&[5]), vec![], vec![6], words(&[6, 0])] {
        let script = Script(VecDeque::from([(words(&[1]), reply)]));
        assert!(Session::handshake(Box::new(script), sync_channel(1).1).is_err());
    }
    let bytes = snapshot();
    for n in 0..bytes.len() {
        assert!(wire::flows(&bytes[..n]).is_err());
    }
    assert!(wire::flows(&words(&[401])).is_err());
    assert!(wire::event(&words(&[1, 32_769])).is_err());
}

#[test]
fn decode_both_event_types() {
    let log = [words(&[1]), string("已连接")].concat();
    assert_eq!(wire::event(&log).unwrap(), "已连接");
    let conn = [
        words(&[2]),
        string("app.exe"),
        words(&[123]),
        string("::1"),
        words(&[80]),
        string("DIRECT"),
    ]
    .concat();
    assert_eq!(
        wire::event(&conn).unwrap(),
        "app.exe (123) → [::1]:80  DIRECT"
    );
}

#[test]
#[ignore = "Opens the local service exclusively. No rules or START are sent."]
fn service_handshake() {
    drop(Session::service().unwrap());
    let mut session = Session::service().unwrap();
    assert!(session.flows().unwrap().is_empty());
}

#[test]
#[ignore = "Exclusive session with temporary rules. Does not start the traffic engine."]
fn service_accepts_profile_without_starting() {
    let mut session = Session::service().unwrap();
    check_configuration(&mut session);
}

fn check_configuration(session: &mut Session) {
    let mut profile = setup();
    profile.proxies[0].username.clear();
    profile.proxies[0].password.clear();
    let rule = &mut profile.rules[1];
    rule.process = "proxybridge-nsh-fixture.exe".into();
    rule.hosts = "192.0.2.1".into();
    profile.validate().unwrap();
    let proxy = session
        .call(&wire::add_proxy(&profile.proxies[0]).unwrap())
        .unwrap();
    assert_ne!(proxy, 0);
    let id = session
        .call(&wire::add_rule(&profile.rules[1], proxy).unwrap())
        .unwrap();
    assert_ne!(id, 0);
    session.set_enabled(false).unwrap();
    session.set_enabled(true).unwrap();
    assert!(session.flows().unwrap().is_empty());
}

#[test]
fn refuses_to_borrow_an_unrelated_service() {
    let path = std::env::temp_dir().join(format!("nsh-engine-test-{}", std::process::id()));
    std::fs::create_dir(&path).unwrap();
    assert!(Session::connect_at(&path).is_err());
    for file in ["ProxyBridgeNSHSvc.exe", "ProxyBridgeEngine.exe"] {
        std::fs::write(path.join(file), []).unwrap();
        assert!(Session::connect_at(&path).is_err());
    }
    for file in ["ProxyBridgeNSHSvc.exe", "ProxyBridgeEngine.exe"] {
        std::fs::remove_file(path.join(file)).unwrap();
    }
    std::fs::remove_dir(path).unwrap();
}

#[test]
#[ignore = "Build the Windows portable directory first. Does not start capture."]
fn packaged_engine() {
    let folder = std::path::PathBuf::from(std::env::var_os("PB_PORTABLE_TEST").unwrap());
    assert!(folder.join("ProxyBridgeEngine.exe").is_file());
    for _ in 0..2 {
        let mut session = Session::connect_at(&folder).unwrap();
        check_configuration(&mut session);
    }
}
