use crate::{Session, pipe, wire::MAX_MESSAGE};
use std::{
    io::{self, Read, Write},
    os::windows::process::CommandExt,
    path::Path,
    process::{Child, Command, Stdio},
    thread,
    time::{Duration, Instant},
};

struct Host(Child);

pub(super) fn connect(engine: &Path) -> Result<Session, String> {
    const CREATE_NO_WINDOW: u32 = 0x08000000;
    let mut host = Host(
        Command::new(engine)
            .arg("--portable")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|err| format!("无法启动随附引擎：{err}"))?,
    );
    let mut events = host.0.stderr.take().ok_or("无法打开引擎事件通道")?;
    let rx = pipe::read_events(move |buf| frame(&mut events, buf))?;
    Session::handshake(Box::new(host), rx)
}

fn frame(input: &mut impl Read, buf: &mut [u8]) -> io::Result<usize> {
    let mut header = [0; 4];
    input.read_exact(&mut header)?;
    let len = u32::from_le_bytes(header) as usize;
    if !(4..=buf.len()).contains(&len) {
        return Err(io::ErrorKind::InvalidData.into());
    }
    input.read_exact(&mut buf[..len])?;
    Ok(len)
}

impl pipe::Control for Host {
    fn exchange(&mut self, request: &[u8]) -> Result<Vec<u8>, String> {
        if !(4..=MAX_MESSAGE).contains(&request.len()) {
            return Err("引擎请求长度无效".into());
        }
        let input = self.0.stdin.as_mut().ok_or("引擎已关闭")?;
        input
            .write_all(&(request.len() as u32).to_le_bytes())
            .and_then(|()| input.write_all(request))
            .map_err(|err| format!("无法向随附引擎发送请求：{err}"))?;
        let mut reply = vec![0; MAX_MESSAGE];
        let len = frame(self.0.stdout.as_mut().ok_or("引擎已关闭")?, &mut reply)
            .map_err(|err| format!("随附引擎无响应，请检查压缩包是否完整：{err}"))?;
        reply.truncate(len);
        Ok(reply)
    }
}

impl Drop for Host {
    fn drop(&mut self) {
        // EOF requests shutdown even when the handshake failed.
        drop(self.0.stdin.take());
        let deadline = Instant::now() + Duration::from_secs(5);
        while matches!(self.0.try_wait(), Ok(None)) && Instant::now() < deadline {
            thread::sleep(Duration::from_millis(15));
        }
        if matches!(self.0.try_wait(), Ok(None)) {
            let _ = self.0.kill();
            let _ = self.0.wait();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_one_frame_and_rejects_invalid_lengths() {
        let mut buf = [0; 8];
        let mut data = &b"\x04\0\0\0abcd\x04\0\0\0efgh"[..];
        assert_eq!(frame(&mut data, &mut buf).unwrap(), 4);
        assert_eq!(&buf[..4], b"abcd");
        assert_eq!(frame(&mut data, &mut buf).unwrap(), 4);
        assert_eq!(&buf[..4], b"efgh");
        for len in [0u32, 3, 9, u32::MAX] {
            assert_eq!(
                frame(&mut &len.to_le_bytes()[..], &mut buf)
                    .unwrap_err()
                    .kind(),
                io::ErrorKind::InvalidData
            );
        }
        assert!(frame(&mut &b"\x04\0\0\0aaa"[..], &mut buf).is_err());
    }
}
