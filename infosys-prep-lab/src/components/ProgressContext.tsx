'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export type CardGrade = 'again' | 'shaky' | 'nailed';

interface ProgressState {
  masteredDocs: string[];
  completedTasks: string[];
  scenarioGrades: Record<string, CardGrade>;
  completedNoteSections: string[];
  noteCardGrades: Record<string, CardGrade>;
}

interface ProgressContextValue extends ProgressState {
  hydrated: boolean;
  toggleDocMastered: (slug: string) => void;
  toggleTaskCompleted: (id: string) => void;
  gradeScenario: (id: string, grade: CardGrade) => void;
  toggleNoteSection: (id: string) => void;
  gradeNoteCard: (id: string, grade: CardGrade) => void;
  resetAllProgress: () => void;
}

const STORAGE_KEY = 'senior-backend-prep-lab-progress-v1';
const EMPTY: ProgressState = {
  masteredDocs: [],
  completedTasks: [],
  scenarioGrades: {},
  completedNoteSections: [],
  noteCardGrades: {},
};

const ProgressContext = createContext<ProgressContextValue>({
  ...EMPTY,
  hydrated: false,
  toggleDocMastered: () => {},
  toggleTaskCompleted: () => {},
  gradeScenario: () => {},
  toggleNoteSection: () => {},
  gradeNoteCard: () => {},
  resetAllProgress: () => {},
});

export function ProgressProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<ProgressState>(EMPTY);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ProgressState>;
        setState({
          masteredDocs: Array.isArray(parsed.masteredDocs) ? parsed.masteredDocs : [],
          completedTasks: Array.isArray(parsed.completedTasks) ? parsed.completedTasks : [],
          scenarioGrades: parsed.scenarioGrades && typeof parsed.scenarioGrades === 'object' ? parsed.scenarioGrades : {},
          completedNoteSections: Array.isArray(parsed.completedNoteSections) ? parsed.completedNoteSections : [],
          noteCardGrades: parsed.noteCardGrades && typeof parsed.noteCardGrades === 'object' ? parsed.noteCardGrades : {},
        });
      }
    } catch {
      // ignore corrupted storage
    } finally {
      setHydrated(true);
    }
  }, []);

  const persist = (updater: (prev: ProgressState) => ProgressState) => {
    setState((prev) => {
      const next = updater(prev);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  };

  const toggleDocMastered = (slug: string) =>
    persist((prev) => ({
      ...prev,
      masteredDocs: prev.masteredDocs.includes(slug)
        ? prev.masteredDocs.filter((s) => s !== slug)
        : [...prev.masteredDocs, slug],
    }));

  const toggleTaskCompleted = (id: string) =>
    persist((prev) => ({
      ...prev,
      completedTasks: prev.completedTasks.includes(id)
        ? prev.completedTasks.filter((s) => s !== id)
        : [...prev.completedTasks, id],
    }));

  const gradeScenario = (id: string, grade: CardGrade) =>
    persist((prev) => ({
      ...prev,
      scenarioGrades: { ...prev.scenarioGrades, [id]: grade },
    }));

  const toggleNoteSection = (id: string) =>
    persist((prev) => ({
      ...prev,
      completedNoteSections: prev.completedNoteSections.includes(id)
        ? prev.completedNoteSections.filter((s) => s !== id)
        : [...prev.completedNoteSections, id],
    }));

  const gradeNoteCard = (id: string, grade: CardGrade) =>
    persist((prev) => ({
      ...prev,
      noteCardGrades: { ...prev.noteCardGrades, [id]: grade },
    }));

  const resetAllProgress = () =>
    persist(() => EMPTY);

  return (
    <ProgressContext.Provider
      value={{
        ...state,
        hydrated,
        toggleDocMastered,
        toggleTaskCompleted,
        gradeScenario,
        toggleNoteSection,
        gradeNoteCard,
        resetAllProgress,
      }}
    >
      {children}
    </ProgressContext.Provider>
  );
}

export function useProgress() {
  return useContext(ProgressContext);
}
