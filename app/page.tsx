import { Header } from "@/components/site/Header";
import { Intro } from "@/components/site/Intro";

export default function Home() {
  return (
    <>
      <Header />
      <main id="main">
        <Intro />
      </main>
    </>
  );
}
