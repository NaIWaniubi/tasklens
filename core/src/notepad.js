import { randomUUID } from 'node:crypto';

export function createNotepad() {
  return { notes: [] };
}

export function addNote(store, input) {
  const content = String(input.content || '').trim();
  if (!content) {
    throw new Error('Note content is required');
  }
  const note = {
    id: randomUUID(),
    taskId: input.taskId || null,
    source: input.source || 'manual',
    content,
    createdAt: new Date().toISOString()
  };
  store.notes.unshift(note);
  return note;
}

export function listNotes(store) {
  return [...store.notes];
}

export function searchNotes(store, query) {
  const normalized = String(query || '').trim().toLowerCase();
  if (!normalized) {
    return listNotes(store);
  }
  return store.notes.filter((note) => note.content.toLowerCase().includes(normalized));
}

export function extractTodos(store) {
  const todos = [];
  for (const note of store.notes) {
    for (const line of note.content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (/^(todo:|待办\s*[:：]|\[\s\]\s*|-\s*\[\s*\]\s*)/i.test(trimmed)) {
        todos.push({
          id: randomUUID(),
          noteId: note.id,
          taskId: note.taskId,
          content: trimmed.replace(/^(todo:|待办\s*[:：]|\[\s\]\s*|-\s*\[\s*\]\s*)/i, '').trim(),
          createdAt: note.createdAt
        });
      }
    }
  }
  return todos;
}
