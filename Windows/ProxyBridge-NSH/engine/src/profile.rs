use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet},
    net::{IpAddr, Ipv4Addr},
};

mod storage;
pub use storage::{load, save};

#[derive(Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Profile {
    pub proxies: Vec<ProxyServer>,
    pub rules: Vec<Rule>,
}

#[derive(Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProxyServer {
    pub id: u32,
    pub name: String,
    pub kind: ProxyKind,
    pub host: String,
    pub port: u16,
    pub username: String,
    pub password: String,
    pub send_domain: bool,
}

#[derive(Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Rule {
    pub id: u32,
    pub name: String,
    pub process: String,
    pub hosts: String,
    pub ports: String,
    pub protocol: Protocol,
    pub action: Action,
    pub proxy_id: Option<u32>,
    pub enabled: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum ProxyKind {
    Socks5,
    Http,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum Protocol {
    Tcp,
    Udp,
    Both,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum Action {
    Proxy,
    Direct,
    Block,
}

impl Profile {
    pub fn validate(&self) -> Result<(), String> {
        if self.proxies.len() > 32 || self.rules.len() > 128 {
            return Err("最多保存 32 个代理和 128 条规则".into());
        }
        let mut proxies = HashMap::new();
        for server in &self.proxies {
            if server.id == 0 || proxies.insert(server.id, server.kind).is_some() {
                return Err("代理 ID 无效或重复".into());
            }
            if !valid_name(&server.name) {
                return Err("代理名称须为 1 到 127 个字符".into());
            }
            if !server
                .host
                .parse::<Ipv4Addr>()
                .is_ok_and(|ip| !ip.is_unspecified())
                && !domain(&server.host, false)
            {
                return Err("代理地址应为 IPv4 地址或域名，无需协议和端口".into());
            }
            if server.port == 0 {
                return Err("代理端口范围为 1 到 65535".into());
            }
            if [&server.username, &server.password]
                .iter()
                .any(|v| v.len() > 255 || v.contains('\0'))
            {
                return Err("用户名和密码各限 255 字节，不能包含空字符".into());
            }
        }
        let mut rules = HashSet::new();
        for rule in &self.rules {
            if rule.id == 0 || !rules.insert(rule.id) {
                return Err("规则 ID 无效或重复".into());
            }
            if !valid_name(&rule.name) {
                return Err("规则名称须为 1 到 127 个字符".into());
            }
            if !list(&rule.process, 24575, |p| !p.is_empty() && p.len() < 1024) {
                return Err("请填写进程名或路径，匹配所有进程请填 *".into());
            }
            if !list(&rule.hosts, 24575, target) {
                return Err("请检查目标地址，多个地址用分号分隔，匹配全部请填 *".into());
            }
            if !list(&rule.ports, 4095, port_pattern) {
                return Err("端口应为 1 到 65535 之间的数字、范围或 *，多个用分号分隔".into());
            }
            match (rule.action, rule.proxy_id) {
                (Action::Proxy, Some(id))
                    if proxies.get(&id) == Some(&ProxyKind::Http)
                        && rule.protocol != Protocol::Tcp =>
                {
                    return Err("HTTP 代理只支持 TCP，请将规则改为 TCP 或选择 SOCKS5".into());
                }
                (Action::Proxy, Some(id)) if proxies.contains_key(&id) => (),
                (Action::Proxy, _) => return Err("请为代理规则选择已有的代理服务器".into()),
                (_, Some(_)) => return Err("直连和阻止规则无需代理服务器".into()),
                (_, None) => (),
            }
        }
        Ok(())
    }
}

fn valid_name(value: &str) -> bool {
    !value.trim().is_empty() && value.chars().count() <= 127 && !value.contains(char::is_control)
}

fn list(value: &str, limit: usize, valid: fn(&str) -> bool) -> bool {
    value.len() <= limit
        && !value.contains(char::is_control)
        && value.split([';', ',']).map(str::trim).all(valid)
}

fn port_pattern(value: &str) -> bool {
    if value == "*" {
        return true;
    }
    let (low, high) = value.split_once('-').unwrap_or((value, value));
    matches!((low.parse::<u16>(), high.parse::<u16>()), (Ok(a), Ok(b)) if a > 0 && a <= b)
}

fn domain(name: &str, pattern: bool) -> bool {
    let name = name.strip_suffix('.').unwrap_or(name);
    name.len() <= 253
        && name.bytes().any(|b| b.is_ascii_alphabetic())
        && name.split('.').all(|label| {
            (1..=63).contains(&label.len())
                && !label.starts_with('-')
                && !label.ends_with('-')
                && label.bytes().all(|b| {
                    b.is_ascii_alphanumeric() || b == b'-' || (pattern && matches!(b, b'*' | b'_'))
                })
        })
}

fn target(value: &str) -> bool {
    if value == "*" || value.parse::<IpAddr>().is_ok() || domain(value, true) {
        return true;
    }
    if let Some((addr, prefix)) = value.split_once('/') {
        return matches!((addr.parse::<IpAddr>(), prefix.parse::<u8>()),
            (Ok(ip), Ok(n)) if n <= if ip.is_ipv4() { 32 } else { 128 });
    }
    if let Some((low, high)) = value.split_once('-') {
        return matches!((low.parse::<IpAddr>(), high.parse::<IpAddr>()),
            (Ok(a), Ok(b)) if a.is_ipv4() == b.is_ipv4() && a <= b);
    }
    value.contains('*')
        && value.split('.').count() == 4
        && value
            .split('.')
            .all(|octet| octet == "*" || octet.parse::<u8>().is_ok())
}

#[cfg(test)]
mod tests;
