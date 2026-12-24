"use client";

import type { Section } from "@/lib/domain/tasks";
import type { Task } from "@/lib/domain/types";
import { openReschedule } from "@/state/editor";
import { useRoom } from "@/state/room";
import { toast, toastError } from "@/state/toasts";

const PRAISE = ["Nicely done.", "One less thing.", "That's finished.", "Lovely work.", "Off your desk."];

/** Task actions with their messages and undo, shared by every view. */
export function useTaskActions() {
  const { repo } = useRoom();

  const complete = async (task: Task) => {
    try {
      const wasSetAside = task.set_aside;
      await repo.completeTask(task.id);
      toast(PRAISE[Math.floor(Math.random() * PRAISE.length)], {
        action: { label: "Undo", run: () => void repo.restoreTask(task.id, wasSetAside).catch(toastError) },
      });
    } catch (error) {
      toastError(error);
    }
  };

  const restore = async (task: Task) => {
    try {
      await repo.restoreTask(task.id);
    } catch (error) {
      toastError(error);
    }
  };

  return {
    complete,
    restore,
    toggle: (task: Task) => (task.completed_at ? restore(task) : complete(task)),
    move: async (task: Task, section: Section) => {
      if (section === "completed") {
        if (!task.completed_at) await complete(task);
        return;
      }
      try {
        if ((await repo.moveToSection(task.id, section)) === "needs-date") openReschedule(task.id);
      } catch (error) {
        toastError(error);
      }
    },
    remove: async (task: Task) => {
      try {
        await repo.deleteTask(task.id);
        toast(`Deleted “${task.title.length > 40 ? `${task.title.slice(0, 40)}…` : task.title}”.`, {
          action: { label: "Undo", run: () => void repo.undeleteTask(task.id).catch(toastError) },
        });
      } catch (error) {
        toastError(error);
      }
    },
  };
}
