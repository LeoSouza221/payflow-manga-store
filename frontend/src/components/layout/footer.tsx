import { Github, Linkedin } from "lucide-react";

function socialUrl(value: string | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

export function Footer() {
  const github = socialUrl(import.meta.env.VITE_GITHUB_URL);
  const linkedin = socialUrl(import.meta.env.VITE_LINKEDIN_URL);
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-4 px-4 py-6 text-sm text-muted sm:px-6">
        <div>
          <p>© {new Date().getFullYear()} PayFlow Manga Store</p>
          <p className="mt-1">
            Metadados fornecidos por{" "}
            <a
              href="https://mangadex.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-primary"
            >
              MangaDex
            </a>
            .
          </p>
        </div>
        <div className="flex gap-4 items-center">
          {github && (
            <a
              className="hover:text-primary"
              href={github}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub"
            >
              <Github size={20} />
            </a>
          )}
          {linkedin && (
            <a
              className="hover:text-primary"
              href={linkedin}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="LinkedIn"
            >
              <Linkedin size={20} />
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}
