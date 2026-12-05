import TaskList, { type TaskItem } from "./TaskList";

/** Today's tasks that are not promises: they can be done, but they never change the score. */
export default function NotThisWeek({ tasks }: { tasks: TaskItem[] }) {
  if (!tasks.length) return null;
  return (
    <details className="mt-s1 rounded-xl border border-border px-s2 py-2">
      <summary className="cursor-pointer text-sm text-muted">Not this week · {tasks.length} (doesn't count)</summary>
      <TaskList compact promote tasks={tasks} />
    </details>
  );
}
