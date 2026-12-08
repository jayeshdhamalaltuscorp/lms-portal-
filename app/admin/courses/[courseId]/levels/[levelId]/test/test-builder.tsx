"use client";
// CSR: runs in the browser (forms, buttons, state). The data comes from page.tsx, which renders on the server.

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CheckCircle2, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Badge, Card, EmptyState } from "@/components/ui/misc";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { cn } from "@/lib/utils";
import type { QuestionType } from "@/lib/types";

// ---------------------------------------------------------------- settings
export interface TestSettings {
  title: string;
  description: string;
  passPercentage: number;
  timeLimitMinutes: number;
  maxAttempts: number;
  questionsPerAttempt: number | null;
}

export function TestSettingsForm({ levelId, initial, exists }: { levelId: string; initial: TestSettings; exists: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const perAttempt = String(form.get("questionsPerAttempt") ?? "").trim();
    setLoading(true);
    try {
      await apiFetch(`/api/admin/levels/${levelId}/test`, {
        method: "PUT",
        body: {
          title: form.get("title"),
          description: form.get("description"),
          passPercentage: Number(form.get("passPercentage")),
          timeLimitMinutes: Number(form.get("timeLimitMinutes")),
          maxAttempts: Number(form.get("maxAttempts")),
          questionsPerAttempt: perAttempt ? Number(perAttempt) : null,
        },
      });
      toast.success(exists ? "Test settings saved." : "Test created. Now add questions.");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Test title" htmlFor="title">
        <Input id="title" name="title" defaultValue={initial.title} required maxLength={150} />
      </Field>
      <Field label="Instructions (optional)" htmlFor="description">
        <Textarea id="description" name="description" defaultValue={initial.description} maxLength={2000} rows={2} />
      </Field>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Field label="Pass mark (%)" htmlFor="passPercentage">
          <Input id="passPercentage" name="passPercentage" type="number" min={1} max={100} defaultValue={initial.passPercentage} required />
        </Field>
        <Field label="Time limit (min)" htmlFor="timeLimitMinutes">
          <Input id="timeLimitMinutes" name="timeLimitMinutes" type="number" min={1} max={300} defaultValue={initial.timeLimitMinutes} required />
        </Field>
        <Field label="Max attempts" htmlFor="maxAttempts">
          <Input id="maxAttempts" name="maxAttempts" type="number" min={1} max={20} defaultValue={initial.maxAttempts} required />
        </Field>
        <Field label="Questions per attempt" htmlFor="questionsPerAttempt" hint="Blank = all. Picked at random.">
          <Input
            id="questionsPerAttempt"
            name="questionsPerAttempt"
            type="number"
            min={1}
            max={500}
            defaultValue={initial.questionsPerAttempt ?? ""}
            placeholder="All"
          />
        </Field>
      </div>
      <Button type="submit" loading={loading}>
        {exists ? "Save settings" : "Create test"}
      </Button>
    </form>
  );
}

export function DeleteTestButton({ levelId, backHref }: { levelId: string; backHref: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function remove() {
    if (!window.confirm("Delete this test with all its questions and every student's attempts? This cannot be undone.")) return;
    setLoading(true);
    try {
      await apiFetch(`/api/admin/levels/${levelId}/test`, { method: "DELETE" });
      toast.success("Test deleted.");
      router.push(backHref);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
      setLoading(false);
    }
  }

  return (
    <Button variant="danger" size="sm" onClick={remove} loading={loading}>
      <Trash2 className="size-4" aria-hidden /> Delete test
    </Button>
  );
}

// ---------------------------------------------------------------- questions
export interface AdminQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  explanation: string;
  options: Array<{ id: string; label: string; isCorrect: boolean }>;
}

const typeLabels: Record<QuestionType, string> = {
  single: "Single choice",
  multiple: "Multiple choice",
  true_false: "True / False",
};

export function QuestionManager({ testId, questions }: { testId: string; questions: AdminQuestion[] }) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(questions.length === 0);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function remove(q: AdminQuestion) {
    if (!window.confirm("Delete this question?")) return;
    setDeletingId(q.id);
    try {
      await apiFetch(`/api/admin/questions/${q.id}`, { method: "DELETE" });
      toast.success("Question deleted.");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {questions.length === 0 && !adding && (
        <EmptyState title="No questions yet" description="Students can't take this test until it has questions." />
      )}

      {questions.map((q, index) =>
        editingId === q.id ? (
          <QuestionForm key={q.id} testId={testId} question={q} onDone={() => setEditingId(null)} />
        ) : (
          <Card key={q.id} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-neutral-500">Q{index + 1}</span>
                  <Badge tone="neutral">{typeLabels[q.type]}</Badge>
                </div>
                <p className="mt-2 whitespace-pre-wrap font-medium text-neutral-900">{q.prompt}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  onClick={() => setEditingId(q.id)}
                  className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100"
                  aria-label="Edit question"
                >
                  <Pencil className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => remove(q)}
                  disabled={deletingId === q.id}
                  className="rounded-md p-1.5 text-red-500 hover:bg-red-50 disabled:opacity-40"
                  aria-label="Delete question"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>
            <ul className="mt-3 space-y-1">
              {q.options.map((o) => (
                <li key={o.id} className={cn("flex items-center gap-2 text-sm", o.isCorrect ? "font-medium text-emerald-700" : "text-neutral-600")}>
                  {o.isCorrect ? <CheckCircle2 className="size-4" aria-label="Correct" /> : <span className="size-4" />}
                  {o.label}
                </li>
              ))}
            </ul>
            {q.explanation && (
              <p className="mt-3 text-sm text-neutral-500">
                <span className="font-medium text-neutral-700">Explanation: </span>
                {q.explanation}
              </p>
            )}
          </Card>
        ),
      )}

      {adding ? (
        <QuestionForm testId={testId} onDone={() => setAdding(false)} />
      ) : (
        <Button variant="secondary" onClick={() => setAdding(true)}>
          <Plus className="size-4" aria-hidden /> Add question
        </Button>
      )}
    </div>
  );
}

interface DraftOption {
  key: string;
  id?: string;
  label: string;
  isCorrect: boolean;
}

let keySeq = 0;
const newKey = () => `opt-${++keySeq}`;

function defaultOptions(type: QuestionType): DraftOption[] {
  if (type === "true_false") {
    return [
      { key: newKey(), label: "True", isCorrect: true },
      { key: newKey(), label: "False", isCorrect: false },
    ];
  }
  return [
    { key: newKey(), label: "", isCorrect: true },
    { key: newKey(), label: "", isCorrect: false },
    { key: newKey(), label: "", isCorrect: false },
    { key: newKey(), label: "", isCorrect: false },
  ];
}

function QuestionForm({ testId, question, onDone }: { testId: string; question?: AdminQuestion; onDone: () => void }) {
  const router = useRouter();
  const [type, setType] = useState<QuestionType>(question?.type ?? "single");
  const [prompt, setPrompt] = useState(question?.prompt ?? "");
  const [explanation, setExplanation] = useState(question?.explanation ?? "");
  const [options, setOptions] = useState<DraftOption[]>(
    question ? question.options.map((o) => ({ ...o, key: newKey() })) : defaultOptions("single"),
  );
  const [saving, setSaving] = useState(false);

  function changeType(next: QuestionType) {
    setType(next);
    if (next === "true_false") setOptions(defaultOptions("true_false"));
    else if (type === "true_false") setOptions(defaultOptions(next));
    else if (next === "single") {
      // Keep only the first correct option.
      setOptions((prev) => {
        let seen = false;
        return prev.map((o) => {
          const keep = o.isCorrect && !seen;
          if (keep) seen = true;
          return { ...o, isCorrect: keep };
        });
      });
    }
  }

  function setCorrect(key: string) {
    setOptions((prev) =>
      prev.map((o) => (type === "multiple" ? (o.key === key ? { ...o, isCorrect: !o.isCorrect } : o) : { ...o, isCorrect: o.key === key })),
    );
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const filled = options.filter((o) => o.label.trim());
    setSaving(true);
    try {
      const body = {
        type,
        prompt,
        explanation,
        options: filled.map((o) => ({ ...(o.id ? { id: o.id } : {}), label: o.label, isCorrect: o.isCorrect })),
      };
      if (question) await apiFetch(`/api/admin/questions/${question.id}`, { method: "PATCH", body });
      else await apiFetch(`/api/admin/tests/${testId}/questions`, { method: "POST", body });
      toast.success(question ? "Question updated." : "Question added.");
      router.refresh();
      onDone();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="border-brand-200 p-5">
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-neutral-900">{question ? "Edit question" : "New question"}</h3>
          <button type="button" onClick={onDone} className="rounded-md p-1 text-neutral-500 hover:bg-neutral-100" aria-label="Cancel">
            <X className="size-4" />
          </button>
        </div>
        <Field label="Type" htmlFor="q-type">
          <Select id="q-type" value={type} onChange={(e) => changeType(e.target.value as QuestionType)}>
            <option value="single">Single choice (one correct answer)</option>
            <option value="multiple">Multiple choice (one or more correct answers)</option>
            <option value="true_false">True / False</option>
          </Select>
        </Field>
        <Field label="Question" htmlFor="q-prompt">
          <Textarea id="q-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} required maxLength={2000} rows={3} />
        </Field>

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-neutral-700">
            Options <span className="font-normal text-neutral-500">(mark the correct {type === "multiple" ? "answers" : "answer"})</span>
          </legend>
          <div className="space-y-2">
            {options.map((o, i) => (
              <div key={o.key} className="flex items-center gap-2">
                <input
                  type={type === "multiple" ? "checkbox" : "radio"}
                  name="correct"
                  checked={o.isCorrect}
                  onChange={() => setCorrect(o.key)}
                  className="size-4 shrink-0 accent-emerald-600"
                  aria-label={`Option ${i + 1} is correct`}
                />
                <Input
                  value={o.label}
                  onChange={(e) => setOptions((prev) => prev.map((x) => (x.key === o.key ? { ...x, label: e.target.value } : x)))}
                  placeholder={`Option ${i + 1}`}
                  maxLength={500}
                  disabled={type === "true_false"}
                  aria-label={`Option ${i + 1}`}
                />
                {type !== "true_false" && options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setOptions((prev) => prev.filter((x) => x.key !== o.key))}
                    className="rounded-md p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-red-500"
                    aria-label={`Remove option ${i + 1}`}
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          {type !== "true_false" && options.length < 8 && (
            <Button
              size="sm"
              variant="ghost"
              className="mt-2"
              onClick={() => setOptions((prev) => [...prev, { key: newKey(), label: "", isCorrect: false }])}
            >
              <Plus className="size-4" aria-hidden /> Add option
            </Button>
          )}
        </fieldset>

        <Field label="Explanation (optional)" htmlFor="q-explanation" hint="Shown after the student passes or uses all attempts.">
          <Textarea id="q-explanation" value={explanation} onChange={(e) => setExplanation(e.target.value)} maxLength={2000} rows={2} />
        </Field>
        <div className="flex gap-2">
          <Button type="submit" loading={saving}>
            {question ? "Save question" : "Add question"}
          </Button>
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}
