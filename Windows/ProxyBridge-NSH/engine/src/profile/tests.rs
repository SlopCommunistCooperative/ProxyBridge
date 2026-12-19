use super::*;

fn sample() -> Profile {
    serde_json::from_str(
        r#"{
        "proxies": [{"id":7,"name":"本地代理","kind":"SOCKS5","host":"127.0.0.1","port":1080,
                     "username":"tester","password":"test-secret-934","sendDomain":true}],
        "rules": [{"id":3,"name":"编辑器","process":"code.exe;editor*.exe","hosts":"*",
                   "ports":"*","protocol":"BOTH","action":"PROXY","proxyId":7,"enabled":true}]
    }"#,
    )
    .unwrap()
}

#[test]
fn supports_target_lists_and_rejects_bad_patterns() {
    let mut profile = sample();
    profile.rules[0].hosts =
        "*.example.com;10.0.*.*;10.0.0.0/8;::1;2001:db8::/32;1.2.3.4-1.2.3.5".into();
    profile.rules[0].ports = "80, 443;8000-8080".into();
    profile.validate().unwrap();
    for invalid in ["", "0", "65536", "80;abc", "443-80", "-1", "80;"] {
        profile.rules[0].ports = invalid.into();
        assert!(profile.validate().is_err(), "accepted port {invalid}");
    }
    profile.rules[0].ports = "*".into();
    for invalid in [
        "",
        "10.1.0.0/33",
        "999.0.0.0",
        "https://abc",
        "a;;b",
        "a\0b",
    ] {
        profile.rules[0].hosts = invalid.into();
        assert!(profile.validate().is_err(), "accepted host {invalid}");
    }
}

#[test]
fn enforces_ids_and_proxy_constraints() {
    let mut profile = sample();
    profile.proxies[0].host = "socks.example.net".into();
    profile.validate().unwrap();
    profile.proxies.push(profile.proxies[0].clone());
    assert!(profile.validate().is_err());
    profile.proxies.pop();
    profile.proxies[0].kind = ProxyKind::Http;
    assert!(profile.validate().is_err());
    profile.rules[0].protocol = Protocol::Tcp;
    profile.validate().unwrap();
    profile.proxies[0].password = "密".repeat(86);
    assert!(profile.validate().is_err());
    profile.proxies.clear();
    assert!(profile.validate().is_err());
    profile.rules[0].action = Action::Direct;
    profile.rules[0].proxy_id = None;
    profile.validate().unwrap();
}

#[test]
fn server_requires_an_ipv4_address_or_hostname() {
    let mut profile = sample();
    for host in [
        "",
        "::1",
        "0.0.0.0",
        "127.0.0.256",
        "foo:443",
        "bad host",
        "*.com",
    ] {
        profile.proxies[0].host = host.into();
        assert!(profile.validate().is_err(), "accepted server {host}");
    }
}

#[test]
fn protects_credentials_and_preserves_corrupt_files() {
    let dir = std::env::temp_dir().join(format!("pb-profile-test-{}", std::process::id()));
    std::fs::create_dir(&dir).unwrap();
    let path = dir.join("profile.dat");
    assert!(storage::read(&path).unwrap() == Profile::default());
    let mut profile = sample();
    storage::write(&path, &profile).unwrap();
    let data = std::fs::read(&path).unwrap();
    let secret = profile.proxies[0].password.as_bytes();
    assert!(!data.windows(secret.len()).any(|part| part == secret));
    assert!(storage::read(&path).unwrap() == profile);
    profile.rules[0].enabled = false;
    storage::write(&path, &profile).unwrap();
    assert!(storage::read(&path).unwrap() == profile);
    std::fs::write(&path, b"damaged").unwrap();
    assert!(storage::read(&path).is_err());
    assert!(storage::write(&path, &profile).is_err());
    assert_eq!(std::fs::read(&path).unwrap(), b"damaged");
    std::fs::remove_file(path).unwrap();
    std::fs::remove_dir(dir).unwrap();
}
