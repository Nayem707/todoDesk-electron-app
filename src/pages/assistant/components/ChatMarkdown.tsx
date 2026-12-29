import { memo, useMemo, useState, useSyncExternalStore } from "react";
import Markdown, { type Components } from "react-markdown";
import { PrismLight as SyntaxHighlighter } from "react-syntax-highlighter";
import bash from "react-syntax-highlighter/dist/esm/languages/prism/bash";
import css from "react-syntax-highlighter/dist/esm/languages/prism/css";
import javascript from "react-syntax-highlighter/dist/esm/languages/prism/javascript";
import json from "react-syntax-highlighter/dist/esm/languages/prism/json";
import jsx from "react-syntax-highlighter/dist/esm/languages/prism/jsx";
import markup from "react-syntax-highlighter/dist/esm/languages/prism/markup";
import python from "react-syntax-highlighter/dist/esm/languages/prism/python";
import tsx from "react-syntax-highlighter/dist/esm/languages/prism/tsx";
import typescript from "react-syntax-highlighter/dist/esm/languages/prism/typescript";
import vscDarkPlus from "react-syntax-highlighter/dist/esm/styles/prism/vsc-dark-plus";
import vs from "react-syntax-highlighter/dist/esm/styles/prism/vs";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { cn } from "../../../utils/cn";
import { getErrorMessage } from "../../../utils/errors";

SyntaxHighlighter.registerLanguage("bash", bash);
SyntaxHighlighter.registerLanguage("sh", bash);
SyntaxHighlighter.registerLanguage("shell", bash);
SyntaxHighlighter.registerLanguage("css", css);
SyntaxHighlighter.registerLanguage("javascript", javascript);
SyntaxHighlighter.registerLanguage("js", javascript);
SyntaxHighlighter.registerLanguage("json", json);
SyntaxHighlighter.registerLanguage("jsx", jsx);
SyntaxHighlighter.registerLanguage("html", markup);
SyntaxHighlighter.registerLanguage("xml", markup);
SyntaxHighlighter.registerLanguage("markup", markup);
SyntaxHighlighter.registerLanguage("python", python);
SyntaxHighlighter.registerLanguage("py", python);
SyntaxHighlighter.registerLanguage("tsx", tsx);
SyntaxHighlighter.registerLanguage("typescript", typescript);
SyntaxHighlighter.registerLanguage("ts", typescript);

interface ChatMarkdownProps {
  content: string;
  className?: string;
}

const remarkPlugins = [remarkGfm, remarkBreaks];

let darkMode = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
const darkModeListeners = new Set<() => void>();
let darkModeWatching = false;

function subscribeDarkMode(listener: () => void) {
  darkModeListeners.add(listener);
  if (!darkModeWatching && typeof document !== "undefined") {
    darkModeWatching = true;
    const observer = new MutationObserver(() => {
      const next = document.documentElement.classList.contains("dark");
      if (next === darkMode) {
        return;
      }
      darkMode = next;
      darkModeListeners.forEach((item) => item());
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  }
  return () => {
    darkModeListeners.delete(listener);
  };
}

function useIsDarkMode() {
  return useSyncExternalStore(subscribeDarkMode, () => darkMode, () => false);
}

export const ChatMarkdown = memo(function ChatMarkdown({ content, className }: ChatMarkdownProps) {
  const dark = useIsDarkMode();
  const components = useMemo<Components>(
    () => ({
      a({ href, children }) {
        return (
          <a
            href={href}
            onClick={(event) => {
              event.preventDefault();
              if (href) {
                window.open(href, "_blank", "noopener,noreferrer");
              }
            }}
          >
            {children}
          </a>
        );
      },
      img() {
        return null;
      },
      code({ className: codeClassName, children, ...props }) {
        const match = /language-(\w+)/.exec(codeClassName || "");
        const codeText = String(children).replace(/\n$/, "");
        const inline = !match && !codeText.includes("\n");

        if (inline) {
          return (
            <code className={codeClassName} {...props}>
              {children}
            </code>
          );
        }

        return <CodeBlock language={match?.[1] || "text"} code={codeText} dark={dark} />;
      },
      hr() {
        return null;
      },
      pre({ children }) {
        return <>{children}</>;
      },
      table({ children }) {
        return (
          <div className="chat-markdown-table-wrap">
            <table>{children}</table>
          </div>
        );
      },
    }),
    [dark],
  );

  if (!content.trim()) {
    return null;
  }

  return (
    <div className={cn("chat-markdown markdown-preview select-text", className)}>
      {/* No rehype-raw: raw HTML/scripts from the model are not executed. */}
      <Markdown remarkPlugins={remarkPlugins} components={components}>
        {content}
      </Markdown>
    </div>
  );
});

function CodeBlock({
  language,
  code,
  dark,
}: {
  language: string;
  code: string;
  dark: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success("Code copied");
      window.setTimeout(() => setCopied(false), 1600);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not copy code."));
    }
  };

  return (
    <div className="chat-code-block">
      <div className="chat-code-header">
        <span className="chat-code-lang">{language}</span>
        <button
          type="button"
          onClick={() => void copyCode()}
          className="chat-code-copy"
          aria-label="Copy code"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <SyntaxHighlighter
        language={language}
        style={dark ? vscDarkPlus : vs}
        customStyle={{
          margin: 0,
          padding: "0.85rem 1rem",
          background: dark ? "#1e1e1e" : "#f8f8f8",
          fontSize: "0.8rem",
          lineHeight: 1.55,
        }}
        codeTagProps={{
          style: {
            fontFamily:
              "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
          },
        }}
        PreTag="div"
        wrapLongLines={false}
      >
        {code}
      </SyntaxHighlighter>
    </div>
  );
}
