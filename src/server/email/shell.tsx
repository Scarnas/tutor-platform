import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";

export type EmailContent = {
  heading: string;
  /** Shown in the inbox list next to the subject. */
  preview: string;
  paragraphs: string[];
  details?: { term: string; value: string }[];
  action?: { label: string; url: string };
  footnote?: string;
};

/**
 * Email clients do not load web fonts or CSS variables reliably, so the palette from
 * docs/design.md is written out here with a system font stack.
 */
const colors = {
  paper: "#fdf0e1",
  surface: "#ffffff",
  ink: "#2b211c",
  soft: "#6a5a4f",
  line: "#efe2d1",
  accent: "#2563eb",
};
const sans = "-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";

export function EmailShell({
  locale,
  siteName,
  signature,
  content,
}: {
  locale: string;
  siteName: string;
  signature: string;
  content: EmailContent;
}) {
  return (
    <Html lang={locale}>
      <Head />
      <Preview>{content.preview}</Preview>
      <Body
        style={{ backgroundColor: colors.paper, margin: 0, padding: "32px 16px", fontFamily: sans }}
      >
        <Container
          style={{
            maxWidth: 560,
            backgroundColor: colors.surface,
            border: `1px solid ${colors.line}`,
            padding: "32px",
          }}
        >
          <Text style={{ fontFamily: sans, fontSize: 20, color: colors.ink, margin: "0 0 24px" }}>
            {siteName}
          </Text>
          <Heading
            as="h1"
            style={{
              fontFamily: sans,
              fontWeight: 700,
              fontSize: 26,
              lineHeight: "32px",
              color: colors.ink,
              margin: "0 0 16px",
            }}
          >
            {content.heading}
          </Heading>
          {content.paragraphs.map((paragraph) => (
            <Text
              key={paragraph}
              style={{ fontSize: 16, lineHeight: "26px", color: colors.ink, margin: "0 0 16px" }}
            >
              {paragraph}
            </Text>
          ))}
          {content.details ? (
            <Section
              style={{
                borderTop: `1px solid ${colors.line}`,
                margin: "8px 0 16px",
                paddingTop: 12,
              }}
            >
              {content.details.map((detail) => (
                <Text
                  key={detail.term}
                  style={{ fontSize: 15, lineHeight: "24px", color: colors.ink, margin: "0 0 4px" }}
                >
                  <span style={{ color: colors.soft }}>{detail.term}: </span>
                  {detail.value}
                </Text>
              ))}
            </Section>
          ) : null}
          {content.action ? (
            <Section style={{ margin: "24px 0" }}>
              <Link
                href={content.action.url}
                style={{
                  display: "inline-block",
                  backgroundColor: colors.accent,
                  color: colors.surface,
                  fontSize: 16,
                  fontWeight: 600,
                  padding: "12px 20px",
                  borderRadius: 2,
                  textDecoration: "none",
                }}
              >
                {content.action.label}
              </Link>
            </Section>
          ) : null}
          {content.footnote ? (
            <Text
              style={{ fontSize: 14, lineHeight: "22px", color: colors.soft, margin: "0 0 16px" }}
            >
              {content.footnote}
            </Text>
          ) : null}
          <Hr style={{ borderColor: colors.line, margin: "24px 0 16px" }} />
          <Text style={{ fontSize: 14, lineHeight: "22px", color: colors.soft, margin: 0 }}>
            {signature}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

/** The same content as readable plain text, for clients that do not render HTML. */
export function emailPlainText(content: EmailContent, signature: string): string {
  const blocks = [content.heading, ...content.paragraphs];
  if (content.details) {
    blocks.push(content.details.map((detail) => `${detail.term}: ${detail.value}`).join("\n"));
  }
  if (content.action) blocks.push(`${content.action.label}: ${content.action.url}`);
  if (content.footnote) blocks.push(content.footnote);
  blocks.push(signature);
  return blocks.join("\n\n");
}
