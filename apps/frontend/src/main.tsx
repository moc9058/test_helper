import React, { FormEvent, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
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

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith("`")) {
      nodes.push(<code key={`code-${match.index}`}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith("**")) {
      nodes.push(<strong key={`bold-${match.index}`}>{token.slice(2, -2)}</strong>);
    } else {
      nodes.push(<em key={`em-${match.index}`}>{token.slice(1, -1)}</em>);
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function renderList(lines: string[], ordered: boolean, key: string) {
  const items = lines.map((line) => line.replace(ordered ? /^\d+\.\s+/ : /^[-*]\s+/, ""));
  const ListTag = ordered ? "ol" : "ul";

  return (
    <ListTag key={key}>
      {items.map((item, index) => (
        <li key={`${item.slice(0, 20)}-${index}`}>{renderInlineMarkdown(item)}</li>
      ))}
    </ListTag>
  );
}

function MessageText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);

  return (
    <div className="messageText">
      {blocks.map((block, blockIndex) => {
        const lines = block.split("\n");
        const heading = block.match(/^(#{1,3})\s+(.+)$/);
        const isUnorderedList = lines.every((line) => /^[-*]\s+/.test(line));
        const isOrderedList = lines.every((line) => /^\d+\.\s+/.test(line));

        if (heading) {
          const HeadingTag = `h${Math.min(heading[1].length + 2, 5)}` as "h3" | "h4" | "h5";
          return <HeadingTag key={`${block.slice(0, 20)}-${blockIndex}`}>{renderInlineMarkdown(heading[2])}</HeadingTag>;
        }

        if (isUnorderedList || isOrderedList) {
          return renderList(lines, isOrderedList, `${block.slice(0, 20)}-${blockIndex}`);
        }

        return (
          <p key={`${block.slice(0, 20)}-${blockIndex}`}>
            {lines.map((line, lineIndex) => (
              <React.Fragment key={`${line.slice(0, 20)}-${lineIndex}`}>
                {lineIndex > 0 ? <br /> : null}
                {renderInlineMarkdown(line)}
              </React.Fragment>
            ))}
          </p>
        );
      })}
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
                    {message.sources.slice(0, 4).map((source) => (
                      <details key={`${source.fileName}-${source.chunkIndex}`}>
                        <summary>
                          {source.fileName} · chunk {source.chunkIndex}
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
