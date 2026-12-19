use super::Profile;
use std::fs::{self, File};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::ptr::{null, null_mut};
use windows_sys::Win32::Foundation::LocalFree;
use windows_sys::Win32::Security::Cryptography::{
    CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN, CryptProtectData, CryptUnprotectData,
};

pub fn load() -> Result<Profile, String> {
    read(&profile_path()?)
}

pub fn save(profile: &Profile) -> Result<(), String> {
    write(&profile_path()?, profile)
}

fn profile_path() -> Result<PathBuf, String> {
    let root = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .ok_or("无法获取本地应用数据目录")?;
    Ok(root.join("ProxyBridge-NSH").join("profile.dat"))
}

pub(super) fn read(path: &Path) -> Result<Profile, String> {
    let encrypted = match fs::read(path) {
        Ok(data) => data,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(Profile::default()),
        Err(e) => return Err(format!("无法读取配置文件，{e}")),
    };
    let data = dpapi(encrypted, Operation::Decrypt)?;
    let profile: Profile = serde_json::from_slice(&data).map_err(|_| "配置文件格式无效")?;
    profile.validate()?;
    Ok(profile)
}

pub(super) fn write(path: &Path, profile: &Profile) -> Result<(), String> {
    profile.validate()?;
    read(path)?;
    let data = serde_json::to_vec(profile).map_err(|_| "无法编码配置")?;
    let encrypted = dpapi(data, Operation::Encrypt)?;
    let dir = path.parent().ok_or("配置路径无效")?;
    fs::create_dir_all(dir).map_err(|e| format!("无法创建配置目录，{e}"))?;
    let tmp = path.with_extension(format!("{}.tmp", std::process::id()));
    let mut file = File::create_new(&tmp).map_err(|e| format!("无法创建配置临时文件，{e}"))?;
    let result = file.write_all(&encrypted).and_then(|_| file.sync_all());
    drop(file);
    if let Err(e) = result.and_then(|_| fs::rename(&tmp, path)) {
        let _ = fs::remove_file(&tmp);
        return Err(format!("无法保存配置，{e}"));
    }
    Ok(())
}

enum Operation {
    Encrypt,
    Decrypt,
}

fn dpapi(mut data: Vec<u8>, operation: Operation) -> Result<Vec<u8>, String> {
    let input = CRYPT_INTEGER_BLOB {
        cbData: data.len().try_into().map_err(|_| "配置文件过大")?,
        pbData: data.as_mut_ptr(),
    };
    let mut output = CRYPT_INTEGER_BLOB::default();
    // Both calls read the input synchronously and return a LocalAlloc buffer.
    unsafe {
        let flags = CRYPTPROTECT_UI_FORBIDDEN;
        let ok = match operation {
            Operation::Encrypt => {
                CryptProtectData(&input, null(), null(), null(), null(), flags, &mut output)
            }
            Operation::Decrypt => CryptUnprotectData(
                &input,
                null_mut(),
                null(),
                null(),
                null(),
                flags,
                &mut output,
            ),
        };
        if ok == 0 || output.pbData.is_null() {
            return Err(match operation {
                Operation::Encrypt => "Windows 无法加密配置",
                Operation::Decrypt => "配置文件已损坏，或当前 Windows 账户无法解密",
            }
            .into());
        }
        let bytes = std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec();
        LocalFree(output.pbData.cast());
        Ok(bytes)
    }
}
