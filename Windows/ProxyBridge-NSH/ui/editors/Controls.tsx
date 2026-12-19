import { Image, keymap, Scroll, type ImageAsset, Text, View, type JSX, type ViewStyle } from "nsh";
import { AlertDialog, Button, Input, Switch, Tooltip } from "nsh/base";

import plus from "../../assets/add.svg";
import { leaveDraft } from "../draft";

export const ink = "#202333";
export const muted = "#5A6074";
export const accent = "#5155CA";
export const line = "#E6E8EF";
export const tint = "#EEEDFF";
export const paper = "#F7F8FB";
export const danger = "#AE2A32";
export const focus = { outlineColor: accent, outlineWidth: 2, outlineOffset: 2 };
export const row = { flexDirection: "row", alignItems: "center" } satisfies ViewStyle;
export const control = {
  height: 34, paddingHorizontal: 11, backgroundColor: "#FFFFFF",
  borderColor: "#858BA0", borderWidth: 1, borderRadius: 7,
};
export const toolbar = { ...row, minHeight: 58, paddingHorizontal: 18, gap: 12, borderBottomWidth: 1, borderColor: line };

export function Hint(props: { text: string }) {
  return (
    <Tooltip style={{ paddingHorizontal: 10, paddingVertical: 6, backgroundColor: ink, borderRadius: 5, maxWidth: 400 }}>
      <Text style={{ fontSize: 12, color: "#FFFFFF", numberOfLines: 4 }}>{props.text}</Text>
    </Tooltip>
  );
}

interface ActionProps {
  label: string;
  icon?: ImageAsset;
  iconOnly?: boolean;
  iconColor?: string;
  shortcut?: string;
  onPress: () => void;
  primary?: boolean;
  link?: boolean;
  danger?: boolean;
  disabled?: boolean;
  compact?: boolean;
  hint?: string;
}

export function Action(props: ActionProps) {
  return (
    <Button
      onPress={props.onPress} disabled={props.disabled} tooltip={props.hint || props.shortcut || props.iconOnly ? <Hint text={props.hint ?? (props.shortcut ? props.label + "  " + props.shortcut : props.label)} /> : undefined}
      accessibilityLabel={props.hint ?? props.label}
      style={{
        ...row, gap: 7, height: props.compact ? 30 : 34, minWidth: 30, borderRadius: 7, paddingHorizontal: props.compact ? 8 : 14,
        alignItems: "center", justifyContent: "center", cursor: "default",
        backgroundColor: props.primary ? accent : props.compact ? "transparent" : "#FFFFFF",
        borderWidth: props.primary || props.compact ? 0 : 1, borderColor: "#B7BDCE",
      }}
      hoverStyle={{ backgroundColor: props.primary ? "#464AB9" : props.danger ? "#FFF0EE" : "#F7F8FB" }}
      focusVisibleStyle={focus} activeStyle={{ backgroundColor: props.primary ? "#373BA4" : "#E8EBFF" }}
      disabledStyle={{ opacity: 0.48, cursor: "default" }}
    >
      <If when={props.icon}>{icon => <Image src={icon()} style={{ width: 16, height: 16, tintColor: props.primary ? "#FFFFFF" : props.iconColor ?? ink }} />}</If>
      <If when={!props.iconOnly}>
        <Text style={{ color: props.primary ? "#FFFFFF" : props.danger ? danger : props.link ? accent : ink, fontSize: 13, fontWeight: props.primary ? 600 : 500 }}>
          {props.label}
        </Text>
      </If>
    </Button>
  );
}

export function Field(props: {
  label: string; value: string; placeholder: string; change: (text: string) => void;
  masked?: boolean; focus?: boolean; invalid?: boolean;
}) {
  return (
    <View style={{ ...row, flex: 1, gap: 8, minWidth: 0 }}>
      <Text style={{ width: 78, color: ink, fontSize: 13 }}>{props.label}</Text>
      <Input
        accessibilityLabel={props.label} value={props.value} placeholder={props.placeholder}
        onChange={({ value }) => props.change(value)} masked={props.masked} autoFocus={props.focus}
        autoCapitalize="none" autoCorrect={false} autoComplete="off"
        style={{ ...control, flex: 1, minWidth: 0, color: ink, fontSize: 13, placeholderColor: muted, borderColor: props.invalid ? danger : control.borderColor, caretColor: accent }}
        focusStyle={{ borderColor: props.invalid ? danger : accent, outlineWidth: 1, outlineColor: props.invalid ? danger : accent }}
      />
    </View>
  );
}

export function Toggle(props: { disabled?: boolean; label: string; checked: boolean; change: (checked: boolean) => void }) {
  return (
    <Switch
      disabled={props.disabled} accessibilityLabel={props.label} checked={props.checked} onChange={({ checked }) => props.change(checked)}
      focusVisibleStyle={focus} style={{ cursor: "default", height: 30, alignItems: "center", justifyContent: "center" }}
      trackStyle={{ width: 34, height: 20, padding: 3, borderRadius: 10, backgroundColor: props.checked ? accent : "#737E99" }}
      thumbStyle={{ width: 14, height: 14, borderRadius: 7, backgroundColor: "#FFFFFF", marginLeft: props.checked ? 14 : 0 }}
    />
  );
}

export function Segments<T extends string>(props: {
  label: string; choices: [T, string][]; selected: T; change: (value: T) => void;
}) {
  return (
    <View style={{ ...row, flex: 1, gap: 8 }}>
      <Text style={{ width: 78, color: ink, fontSize: 13 }}>{props.label}</Text>
      <View style={{ ...row, flex: 1, borderRadius: 7, backgroundColor: "#E6E8EF", padding: 3 }}>
        <Each of={props.choices}>{(item) =>
          <Button
            accessibilityLabel={item()[1]} focusVisibleStyle={focus} selected={props.selected === item()[0]} onPress={() => props.change(item()[0])}
            style={{ flex: 1, alignItems: "center", justifyContent: "center", height: 28, cursor: "default", borderRadius: 5 }}
            hoverStyle={{ backgroundColor: "#E3EAF2" }} selectedStyle={{ backgroundColor: "#FFFFFF", boxShadow: "0 1px 3px rgba(28, 34, 63, 0.14)" }}
          >
            <Text style={{ fontSize: 13, fontWeight: 600, color: props.selected === item()[0] ? accent : muted }}>{item()[1]}</Text>
          </Button>
        }</Each>
      </View>
    </View>
  );
}

export function Problem(props: { message: string }) {
  return <If when={props.message}><Text style={{ fontSize: 13, color: danger, flexShrink: 1 }}>{props.message}</Text></If>;
}

export function Form(props: { dirty: boolean; title: string; problem: string; submit: () => void; cancel: () => void; children: JSX.Element }) {
  keymap.bind("ctrl+s", props.submit);
  keymap.bind("escape", () => leaveDraft(props.dirty, props.cancel), { when: "always" });
  return (
    <View style={{ height: 294, maxHeight: "76%", borderTopWidth: 1, borderColor: line, backgroundColor: "#F8F9FC" }}>
      <View style={{ ...row, height: 42, paddingHorizontal: 20, gap: 12 }}>
        <Text style={{ color: ink, fontSize: 15, fontWeight: 600 }}>{props.title}</Text>
        <If when={props.dirty}><Text style={{ color: "#895007", fontSize: 12 }}>尚未保存</Text></If>
      </View>
      <Scroll style={{ flex: 1 }} contentStyle={{ paddingHorizontal: 20, paddingTop: 3, paddingBottom: 10, gap: 12 }}>
        {props.children}
      </Scroll>
      <View style={{ ...row, paddingHorizontal: 20, height: 57, gap: 8, borderTopWidth: 1, borderColor: line }}>
        <View style={{ flex: 1 }}>
          <If when={!!props.problem} else={<Text style={{ color: muted, fontSize: 12 }}>{props.dirty ? "请先保存或取消编辑    Ctrl+S 保存，Esc 返回" : "Ctrl+S 保存，Esc 返回"}</Text>}>
            <Problem message={props.problem} />
          </If>
        </View>
        <Action primary label="保存" shortcut="Ctrl+S" onPress={props.submit} />
        <Action label="取消" onPress={props.cancel} />
      </View>
    </View>
  );
}

export function Table(props: {
  title: string; hint: string; addLabel: string; add: () => void; problem: string;
  columns: JSX.Element; empty: boolean; emptyMessage: string; children: JSX.Element; editing: boolean;
}) {
  keymap.bind("ctrl+n", () => { if (!props.editing) props.add(); });
  return (
    <View style={{ flex: 1, backgroundColor: "#FFFFFF" }}>
      <View style={toolbar}>
        <Action primary icon={plus} shortcut="Ctrl+N" label={props.addLabel} disabled={props.editing} onPress={props.add} />
        <View style={{ width: 2 }} />
        <Text style={{ color: muted, fontSize: 13 }}>{props.hint}</Text>
      </View>
      <If when={props.problem && !props.editing}><View style={{ padding: 8 }}><Problem message={props.problem} /></View></If>
      <View style={{ ...row, height: 35, paddingHorizontal: 19, gap: 12, backgroundColor: "#F9FAFC", borderBottomWidth: 1, borderColor: line }}>
        {props.columns}
      </View>
      <If when={props.empty} else={<Scroll style={{ flex: 1 }}>{props.children}</Scroll>}>
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", gap: 6 }}>
          <Text style={{ fontSize: 14, color: ink, fontWeight: 500 }}>暂无{props.title}</Text>
          <If when={!props.editing}><Text style={{ fontSize: 13, color: muted }}>{props.emptyMessage}</Text></If>
        </View>
      </If>
    </View>
  );
}

export async function confirmDelete(name: string) {
  const result = await AlertDialog.show({
    title: `删除“${name}”？`, description: "删除后无法恢复。", closeOnEscape: true,
    actions: [{ id: "cancel", label: "取消", role: "cancel" }, { id: "delete", label: "确认删除", role: "destructive" }],
  });
  return result.action === "delete";
}
