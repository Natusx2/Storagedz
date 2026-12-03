import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

const storageKey = '@odot-list/tasks';
const loadErrors = {
  storage: 'Не вдалося прочитати збережені завдання.',
  server: 'Не вдалося завантажити завдання із сервера.',
};

let pendingSave = Promise.resolve();

function saveTodos(tasks) {
  const save = pendingSave.then(() => AsyncStorage.setItem(storageKey, JSON.stringify(tasks)));
  pendingSave = save.catch(() => {});
  return save;
}

export default function useTodoStorage() {
  const [tasks, setTasks] = useState(null);
  const [loadStatus, setLoadStatus] = useState('loading');
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    async function loadTodos() {
      let errorType = 'storage';

      try {
        await pendingSave;
        const value = await AsyncStorage.getItem(storageKey);
        if (controller.signal.aborted) return;

        if (value !== null) {
          const savedTasks = JSON.parse(value);
          if (!Array.isArray(savedTasks)) throw new Error('Invalid stored tasks');
          setTasks(savedTasks);
        } else {
          errorType = 'server';
          const response = await fetch('https://dummyjson.com/todos?limit=0', {
            signal: controller.signal,
          });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);

          const data = await response.json();
          if (!Array.isArray(data.todos)) throw new Error('Invalid server tasks');
          if (controller.signal.aborted) return;
          setTasks(data.todos);
        }

        setLoadStatus('ready');
      } catch {
        if (!controller.signal.aborted) setLoadStatus(errorType);
      }
    }

    loadTodos();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (tasks === null) return;

    let active = true;
    saveTodos(tasks).then(
      () => { if (active) setSaveError(''); },
      () => { if (active) setSaveError('Не вдалося зберегти завдання на пристрої.'); },
    );

    return () => { active = false; };
  }, [tasks]);

  function addTask(task) {
    setTasks((previous) => {
      const list = previous ?? [];
      return [{ ...task, id: `local-${list.length + 1}` }, ...list];
    });
  }

  return {
    tasks: tasks ?? [],
    loading: loadStatus === 'loading',
    canAddTask: loadStatus === 'ready' || loadStatus === 'server',
    loadError: loadErrors[loadStatus] ?? '',
    saveError,
    addTask,
  };
}
