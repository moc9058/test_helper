import React, { FormEvent, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import ReactMarkdown from "react-markdown";
import "./styles.css";

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8080";

const courses = [
  { id: "management-information-systems", label: "MIS" },
  { id: "principles-of-marketing", label: "Marketing" },
  { id: "production-management", label: "Production" },
  { id: "theory-of-advertising", label: "Advertising" }
] as const;

type CourseId = (typeof courses)[number]["id"];
type VectorDimension = 1536 | 768;
type ChatModelId = "gemini-3-flash-preview" | "gemini-3-pro-preview";

const vectorDimensions = [
  { value: 1536, label: "1536" },
  { value: 768, label: "768" }
] as const;

const chatModels = [
  { id: "gemini-3-flash-preview", label: "3 Flash" },
  { id: "gemini-3-pro-preview", label: "3 Pro" }
] as const;

type Source = {
  fileName: string;
  chunkIndex: number;
  snippet: string;
  distance?: number;
};

type Message = {
  role: "user" | "assistant";
  text: string;
  sources?: Source[];
};

function MessageText({ text }: { text: string }) {
  return (
    <div className="messageText">
      <ReactMarkdown>{text}</ReactMarkdown>
    </div>
  );
}

function App() {
  const [courseId, setCourseId] = useState<CourseId>("management-information-systems");
  const [vectorDimension, setVectorDimension] = useState<VectorDimension>(768);
  const [chatModel, setChatModel] = useState<ChatModelId>("gemini-3-flash-preview");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const currentCourse = useMemo(
    () => courses.find((course) => course.id === courseId) ?? courses[0],
    [courseId]
  );

  async function submitQuestion(event: FormEvent) {
    event.preventDefault();
    const message = input.trim();

    if (!message || isLoading) {
      return;
    }

    setInput("");
    setIsLoading(true);
    setMessages((previous) => [...previous, { role: "user", text: message }]);

    try {
      const response = await fetch(`${apiBaseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courseId, message, vectorDimension, chatModel })
      });

      if (!response.ok) {
        const errorBody = (await response.json().catch(() => null)) as
          | { error?: string; detail?: string; message?: string }
          | null;
        const detail = errorBody?.detail ?? errorBody?.message ?? errorBody?.error;
        throw new Error(detail ? `${response.status}: ${detail}` : `Request failed with ${response.status}`);
      }

      const data = (await response.json()) as { answer: string; sources: Source[] };
      setMessages((previous) => [
        ...previous,
        { role: "assistant", text: data.answer, sources: data.sources }
      ]);
    } catch (error) {
      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          text:
            error instanceof Error
              ? `I could not reach the course assistant: ${error.message}`
              : "I could not reach the course assistant."
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="shell">
      <section className="workspace" aria-label="Course chatbot">
        <header className="topbar">
          <div>
            <h1>Academic Credit Bank</h1>
            <p>
              {currentCourse.label} mode · {vectorDimension}d search ·{" "}
              {chatModels.find((model) => model.id === chatModel)?.label}
            </p>
          </div>
          <div className="controls">
            <div className="courseSwitch" aria-label="Course mode">
              {courses.map((course) => (
                <button
                  className={course.id === courseId ? "active" : ""}
                  key={course.id}
                  onClick={() => setCourseId(course.id)}
                  type="button"
                >
                  {course.label}
                </button>
              ))}
            </div>
            <div className="dimensionSwitch" aria-label="Vector dimension">
              {vectorDimensions.map((dimension) => (
                <button
                  className={dimension.value === vectorDimension ? "active" : ""}
                  key={dimension.value}
                  onClick={() => setVectorDimension(dimension.value)}
                  type="button"
                >
                  {dimension.label}
                </button>
              ))}
            </div>
            <div className="modelSwitch" aria-label="Chat model">
              {chatModels.map((model) => (
                <button
                  className={model.id === chatModel ? "active" : ""}
                  key={model.id}
                  onClick={() => setChatModel(model.id)}
                  type="button"
                >
                  {model.label}
                </button>
              ))}
            </div>
          </div>
        </header>

        <div className="messages">
          {messages.length === 0 ? (
            <div className="emptyState">
              <h2>Ask from your class PDF</h2>
              <p>Select a course mode and ask a specific question from the uploaded material.</p>
            </div>
          ) : (
            messages.map((message, index) => (
              <article className={`message ${message.role}`} key={`${message.role}-${index}`}>
                <MessageText text={message.text} />
                {message.sources?.length ? (
                  <div className="sources">
                    {message.sources.slice(0, 4).map((source, sourceIndex) => (
                      <details key={`${source.fileName}-${source.chunkIndex}`}>
                        <summary>
                          Source {sourceIndex + 1}
                        </summary>
                        <p>{source.snippet}</p>
                      </details>
                    ))}
                  </div>
                ) : null}
              </article>
            ))
          )}
          {isLoading ? <div className="loading">Thinking...</div> : null}
        </div>

        <form className="composer" onSubmit={submitQuestion}>
          <input
            aria-label="Question"
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ask a question from the selected course PDF"
            value={input}
          />
          <button disabled={isLoading || input.trim().length === 0} type="submit">
            Send
          </button>
        </form>
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
