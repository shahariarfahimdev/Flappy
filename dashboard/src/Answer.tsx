import Markdown from "react-markdown";
import highlight from "rehype-highlight";
export default function Answer({ text }: { text: string }) {
  return (
    <Markdown
      skipHtml
      rehypePlugins={[highlight]}
      disallowedElements={["img", "a"]}
      unwrapDisallowed
    >
      {text}
    </Markdown>
  );
}
