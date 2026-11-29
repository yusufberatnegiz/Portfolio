// Public identity used by client components (Header, Intro). Kept separate from content/cv-draft.json
// so the full CV draft (GPA, notes) never ships in client JS; About reads the rest on the server.
// shortcut: duplicated from cv-draft.json, merge when the CV data becomes final.
export const site = {
  name: "Yusuf Berat Negiz",
  title: "Software developer",
  links: {
    email: "yusufberatnegiz@gmail.com",
    linkedin: "https://www.linkedin.com/in/yusuf-berat-negiz-b55a4a289/",
    github: "https://github.com/yusufberatnegiz",
    instagram: "https://www.instagram.com/ysuphnegiz",
  },
} as const;
