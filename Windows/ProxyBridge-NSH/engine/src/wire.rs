use crate::profile::{Action, Protocol, ProxyKind, ProxyServer, Rule};
use serde::Serialize;

// ProxyBridge v4.4.0_Windows, Windows/src/service/pb_proto.h.
pub(crate) const MAX_MESSAGE: usize = 64 * 1024;
pub(crate) const MAX_FLOWS: u32 = 400;
const BAD_FRAME: &str = "ProxyBridge 服务消息格式无效";

#[repr(u32)]
pub(crate) enum Op {
    Hello = 1,
    AddProxy = 2,
    AddRule = 6,
    TrafficLog = 13,
    Start = 15,
    Stop = 16,
    Enabled = 17,
    GetFlows = 19,
}

pub(crate) fn request(op: Op, args: &[u32]) -> Vec<u8> {
    let mut data = (op as u32).to_le_bytes().to_vec();
    for n in args {
        data.extend(n.to_le_bytes());
    }
    data
}

fn put_string(buf: &mut Vec<u8>, value: &str) -> Result<(), String> {
    if value.len() > 32 * 1024 || buf.len() + value.len() + 4 > MAX_MESSAGE || value.contains('\0')
    {
        return Err("配置字段过长或包含空字符".into());
    }
    buf.extend((value.len() as u32).to_le_bytes());
    buf.extend(value.as_bytes());
    Ok(())
}

pub(crate) fn add_proxy(proxy: &ProxyServer) -> Result<Vec<u8>, String> {
    let kind = match proxy.kind {
        ProxyKind::Http => 0,
        ProxyKind::Socks5 => 1,
    };
    let mut buf = request(Op::AddProxy, &[kind]);
    put_string(&mut buf, &proxy.host)?;
    buf.extend(u32::from(proxy.port).to_le_bytes());
    put_string(&mut buf, &proxy.username)?;
    put_string(&mut buf, &proxy.password)?;
    buf.extend(u32::from(proxy.send_domain).to_le_bytes());
    Ok(buf)
}

fn split_hosts(hosts: &str) -> (String, String) {
    let mut ips = Vec::new();
    let mut domains = Vec::new();
    for item in hosts
        .split([';', ','])
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        if item == "*" {
            return ("*".into(), "*".into());
        }
        let v6 = item.contains(':');
        if item
            .bytes()
            .all(|b| b.is_ascii_digit() || b".-/*:".contains(&b) || (v6 && b.is_ascii_hexdigit()))
        {
            ips.push(item);
        } else {
            domains.push(item);
        }
    }
    let join = |items: Vec<&str>| {
        if items.is_empty() {
            "*".into()
        } else {
            items.join(";")
        }
    };
    (join(ips), join(domains))
}

pub(crate) fn add_rule(rule: &Rule, proxy: u32) -> Result<Vec<u8>, String> {
    let mut buf = request(Op::AddRule, &[]);
    let (ips, domains) = split_hosts(&rule.hosts);
    for field in [&rule.process, &ips, &rule.ports, &domains] {
        put_string(&mut buf, field)?;
    }
    let protocol: u32 = match rule.protocol {
        Protocol::Tcp => 0,
        Protocol::Udp => 1,
        Protocol::Both => 2,
    };
    let action = match rule.action {
        Action::Proxy => 0,
        Action::Direct => 1,
        Action::Block => 2,
    };
    for n in [protocol, action, proxy, 0] {
        buf.extend(n.to_le_bytes());
    }
    if buf.len() > MAX_MESSAGE {
        return Err("单条规则超过 64 KiB，无法发送".into());
    }
    Ok(buf)
}

struct Frame<'a>(&'a [u8]);

impl Frame<'_> {
    fn number(&mut self) -> Result<u32, String> {
        let (bytes, rest) = self.0.split_first_chunk::<4>().ok_or(BAD_FRAME)?;
        self.0 = rest;
        Ok(u32::from_le_bytes(*bytes))
    }

    fn wide(&mut self) -> Result<u64, String> {
        let low = u64::from(self.number()?);
        Ok(low | (u64::from(self.number()?) << 32))
    }

    fn string(&mut self) -> Result<String, String> {
        let n = self.number()?;
        if n == u32::MAX {
            return Ok(String::new());
        }
        if n > 32 * 1024 {
            return Err(BAD_FRAME.into());
        }
        let (bytes, rest) = self.0.split_at_checked(n as usize).ok_or(BAD_FRAME)?;
        self.0 = rest;
        Ok(String::from_utf8_lossy(bytes).into_owned())
    }

    fn finish(self) -> Result<(), String> {
        if !self.0.is_empty() {
            return Err(BAD_FRAME.into());
        }
        Ok(())
    }
}

pub(crate) fn response(bytes: &[u8]) -> Result<u32, String> {
    let mut frame = Frame(bytes);
    let result = frame.number()?;
    frame.finish()?;
    Ok(result)
}

#[derive(Serialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Flow {
    pub id: String,
    pub pid: u32,
    pub process: String,
    pub host: String,
    pub port: u16,
    pub protocol: &'static str,
    pub sent: u64,
    pub received: u64,
    pub age_ms: Option<u32>,
    pub rule_id: u32,
    pub proxy_id: u32,
}

pub(crate) fn flows(bytes: &[u8]) -> Result<Vec<Flow>, String> {
    let mut frame = Frame(bytes);
    let count = frame.number()?;
    if count > MAX_FLOWS {
        return Err(BAD_FRAME.into());
    }
    let mut rows = Vec::with_capacity(count as usize);
    for _ in 0..count {
        let id = frame.wide()?.to_string();
        let pid = frame.number()?;
        let flags = frame.number()?;
        let port = frame.number()?.try_into().map_err(|_| BAD_FRAME)?;
        let proxy_id = frame.number()?;
        let rule_id = frame.number()?;
        let age = frame.number()?;
        rows.push(Flow {
            id,
            pid,
            port,
            proxy_id,
            rule_id,
            protocol: if flags & 1 == 0 { "TCP" } else { "UDP" },
            age_ms: (age != u32::MAX).then_some(age),
            sent: frame.wide()?,
            received: frame.wide()?,
            process: frame.string()?,
            host: frame.string()?,
        });
    }
    frame.finish()?;
    Ok(rows)
}

pub(crate) fn event(bytes: &[u8]) -> Result<String, String> {
    let mut frame = Frame(bytes);
    let line = match frame.number()? {
        1 => frame.string()?,
        2 => {
            let process = frame.string()?;
            let pid = frame.number()?;
            let host = frame.string()?;
            let port = frame.number()?;
            let info = frame.string()?;
            let address = if host.contains(':') {
                format!("[{host}]")
            } else {
                host
            };
            format!("{process} ({pid}) → {address}:{port}  {info}")
        }
        _ => return Err(BAD_FRAME.into()),
    };
    frame.finish()?;
    Ok(line)
}
