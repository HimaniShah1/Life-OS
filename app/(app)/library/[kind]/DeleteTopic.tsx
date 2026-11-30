"use client";
import { useDialog } from "@/components/ConfirmDialog";
import { useRouter } from "next/navigation";
import { mutate } from "@/lib/mutate";

export default function DeleteTopic({ id, title }: { id: number; title: string }) {
  const router = useRouter();
  const { confirm, notify } = useDialog();
  return (
    <button
      type="button"
      className="text-xs text-muted underline"
      onClick={async () => {
        if (!(await confirm({ title: `Delete "${title}"?`, body: "Its items and notes are deleted with it.", confirmLabel: "Delete", danger: true }))) return;
        const res = await mutate({ method: "DELETE", url: `/api/library/topics/${id}` });
        if (res.ok) router.refresh();
        else await notify("Could not delete the topic", res.error);
      }}
    >
      Delete topic
    </button>
  );
}
