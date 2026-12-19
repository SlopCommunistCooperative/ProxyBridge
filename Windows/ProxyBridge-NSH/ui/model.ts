export interface ProxyServer {
  id: number;
  name: string;
  kind: "SOCKS5" | "HTTP";
  host: string;
  port: number;
  username: string;
  password: string;
  sendDomain: boolean;
}

export interface Rule {
  id: number;
  name: string;
  process: string;
  hosts: string;
  ports: string;
  protocol: "TCP" | "UDP" | "BOTH";
  action: "PROXY" | "DIRECT" | "BLOCK";
  proxyId: number | null;
  enabled: boolean;
}

export interface Profile {
  proxies: ProxyServer[];
  rules: Rule[];
}

export interface EditorProps {
  quickAdd?: () => void;
  onDirty?: (changed: boolean) => void;
  profile: () => Profile;
  save: (profile: Profile) => string;
}
