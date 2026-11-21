"use client";
import { useRouter } from "next/navigation";
import { mutate } from "@/lib/mutate";

export default function DeleteTopic({ id, title }: { id: number; title: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="text-xs text-muted underline"
      onClick={async () => {
        if (!confirm(`Delete "${title}" with all its items and notes?`)) return;
        const res = await mutate({ method: "DELETE", url: `/api/library/topics/${id}` });
        if (res.ok) router.refresh();
        else alert(res.error);
      }}
    >
      Delete topic
    </button>
  );
}
