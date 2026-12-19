import { AlertDialog } from "nsh/base";

let asking = false;

export async function leaveDraft(dirty: boolean, leave: () => void) {
  if (asking) return;
  if (!dirty) return leave();
  asking = true;
  try {
    const result = await AlertDialog.show({
      title: "放弃未保存的修改？",
      description: "离开后，本次填写的内容将丢失。",
      closeOnEscape: true,
      actions: [
        { id: "stay", label: "继续编辑", role: "cancel" },
        { id: "discard", label: "放弃修改", role: "destructive" },
      ],
    });
    if (result.action === "discard") leave();
  } finally {
    asking = false;
  }
}
