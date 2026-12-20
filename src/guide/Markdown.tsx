import { createElement, type FC, Fragment, type ReactNode } from "react";

type Props = {
  markdown: string;
  badge?: ReactNode;
};

const inlinePattern = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\((?:[^()\n]|\([^()\n]*\))+\))/g;

function inline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let offset = 0;
  for (const match of text.matchAll(inlinePattern)) {
    const index = match.index;
    const token = match[0];
    if (index > offset) nodes.push(<Fragment key={`text-${offset}`}>{text.slice(offset, index)}</Fragment>);
    if (token.startsWith("`")) {
      nodes.push(<code key={index}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith("**")) {
      nodes.push(<strong key={index}>{inline(token.slice(2, -2))}</strong>);
    } else {
      const link = token.match(/^\[([^\]]+)\]\((.*)\)$/);
      if (link) {
        nodes.push(
          <a key={index} href={link[2]}>
            {inline(link[1])}
          </a>,
        );
      }
    }
    offset = index + token.length;
  }
  if (offset < text.length) nodes.push(<Fragment key={`text-${offset}`}>{text.slice(offset)}</Fragment>);
  return nodes;
}

function slug(text: string): string {
  return text
    .replace(/[`*_~]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^\p{Letter}\p{Number}\s-]/gu, "")
    .replace(/\s+/g, "-");
}

function tableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function isTableSeparator(line: string | undefined): boolean {
  return (
    line !== undefined && line.trim().startsWith("|") && tableCells(line).every((cell) => /^:?-{3,}:?$/.test(cell))
  );
}

function isBlockStart(lines: string[], index: number): boolean {
  const line = lines[index] ?? "";
  return (
    /^(?:#{1,6}\s|```|---\s*$|[-*]\s+|\d+\.\s+)/.test(line) ||
    (line.trim().startsWith("|") && isTableSeparator(lines[index + 1]))
  );
}

export const Markdown: FC<Props> = ({ markdown, badge }) => {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  const slugs = new Map<string, number>();
  let firstHeading = true;
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index++;
      continue;
    }

    const fence = line.match(/^```([^\s]*)/);
    if (fence) {
      const code: string[] = [];
      index++;
      while (index < lines.length && !lines[index].startsWith("```")) {
        code.push(lines[index]);
        index++;
      }
      index++;
      blocks.push(
        <pre key={blocks.length}>
          <code className={fence[1] ? `language-${fence[1]}` : undefined}>{code.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      const baseSlug = slug(heading[2]);
      const occurrence = slugs.get(baseSlug) ?? 0;
      slugs.set(baseSlug, occurrence + 1);
      const id = occurrence ? `${baseSlug}-${occurrence}` : baseSlug;
      const content = inline(heading[2]);
      if (firstHeading && badge) content.push(<Fragment key="badge">{badge}</Fragment>);
      firstHeading = false;
      blocks.push(createElement(`h${level}`, { id, key: blocks.length }, content));
      index++;
      continue;
    }

    if (/^---\s*$/.test(line)) {
      blocks.push(<hr key={blocks.length} />);
      index++;
      continue;
    }

    if (line.trim().startsWith("|") && isTableSeparator(lines[index + 1])) {
      const headers = tableCells(line);
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length && lines[index].trim().startsWith("|")) {
        rows.push(tableCells(lines[index]));
        index++;
      }
      blocks.push(
        <table key={blocks.length}>
          <thead>
            <tr>
              {headers.map((header, cellIndex) => (
                <th key={cellIndex}>{inline(header)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex}>{inline(cell)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>,
      );
      continue;
    }

    const listItem = line.match(/^([-*]|\d+\.)\s+(.+)$/);
    if (listItem) {
      const ordered = /^\d/.test(listItem[1]);
      const start = ordered ? Number.parseInt(listItem[1], 10) : undefined;
      const items: string[] = [];
      while (index < lines.length) {
        const item = lines[index].match(/^([-*]|\d+\.)\s+(.+)$/);
        if (!item || /^\d/.test(item[1]) !== ordered) break;
        items.push(item[2]);
        index++;
      }
      blocks.push(
        createElement(
          ordered ? "ol" : "ul",
          { key: blocks.length, start },
          items.map((item, itemIndex) => <li key={itemIndex}>{inline(item)}</li>),
        ),
      );
      continue;
    }

    const paragraph = [line.trim()];
    index++;
    while (index < lines.length && lines[index].trim() && !isBlockStart(lines, index)) {
      paragraph.push(lines[index].trim());
      index++;
    }
    blocks.push(<p key={blocks.length}>{inline(paragraph.join(" "))}</p>);
  }

  return <div className="markdown-body">{blocks}</div>;
};
