import type { CSSProperties } from "react";
import { phases as P } from "./exai.timing";
import s from "./exai.module.css";

const materials = ["Past exam PDF", "Lecture notes"];
const examStyle = ["English", "6 marks", "Explain", "Medium", "Short answer"];
const answer = "Iron oxidizes.";
const candidateSwitch = {
  ...delay(P.candidate),
  "--exit": `${P.passed.at}s`,
} as CSSProperties;

function delay({ at, dur, stagger = 0 }: { at: number; dur: number; stagger?: number }, index = 0) {
  return {
    "--d": `${(at + index * stagger).toFixed(3)}s`,
    "--duration": `${dur}s`,
  } as CSSProperties;
}

export function ExaiVisual() {
  return (
    <div className={s.scene} data-ui aria-hidden="true">
      <header className={s.nav}>
        <div className={s.trail}>
          <strong className={s.brand}>Exai</strong>
          <span className={s.separator}>/</span>
          <span>Materials Science</span>
        </div>
        <span className={s.count} style={delay(P.question)}>1 / 5</span>
      </header>
      <div className={s.progressTrack}>
        <div className={s.progress} style={delay(P.question)} />
      </div>

      <div className={s.content}>
        <div className={s.course}>
          <div className={s.courseRow}>
            <strong>Materials</strong>
            <div className={s.chips}>
              {materials.map((label, index) => (
                <span key={label} className={s.material} style={delay(P.materials, index)}>{label}</span>
              ))}
            </div>
          </div>
          <div className={`${s.expand} ${s.enter}`} style={delay(P.profile)}>
            <div>
              <div className={`${s.courseRow} ${s.profile}`}>
                <strong>Exam style</strong>
                <div className={s.chips}>
                  {examStyle.map((label) => <span key={label} className={s.badge}>{label}</span>)}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className={`${s.expand} ${s.enter}`} style={delay(P.question)}>
          <div>
            <article className={s.practice}>
              <header className={s.questionHeader}>
                <div className={s.chips}>
                  <strong>Q1</strong>
                  <span className={s.badge}>Short answer</span>
                </div>
                <span className={`${s.badge} ${s.difficulty}`}>Medium</span>
              </header>
              <div className={s.questionBody}>
                <div>
                  <div className={`${s.expand} ${s.accepted}`} style={candidateSwitch}>
                    <p className={s.prompt}>Explain rust.</p>
                  </div>
                  <div className={`${s.expand} ${s.candidate}`} style={candidateSwitch}>
                    <p className={s.rejected}>
                      <s>Q2. Explain why iron rusts.</s> <span>Copied stem, rejected</span>
                    </p>
                  </div>
                  <div
                    className={`${s.expand} ${s.checks}`}
                    style={{ ...delay(P.passed), "--exit": `${P.checksExit}s` } as CSSProperties}
                  >
                    <p className={s.passed}>✓ Original · Unique · Well formed</p>
                  </div>
                </div>
                <p className={s.sources}>Past exam Q2 · Lecture notes</p>
                <div className={s.answer}>
                  <span className={s.placeholder} style={delay(P.placeholder)}>Write your answer here...</span>
                  <span>
                    {Array.from(answer, (character, index) => (
                      <span key={index} className={s.letter} style={delay(P.answer, index)}>{character}</span>
                    ))}
                  </span>
                </div>
              </div>
              <div className={`${s.expand} ${s.enter}`} style={delay(P.result)}>
                <div>
                  <div className={s.result}>
                    <div className={s.scoreRow}>
                      <span className={s.verdict}>✗ Incorrect</span>
                      <span className={s.points}>4.0 / 20.0 pts</span>
                    </div>
                    <p>Explain how oxygen and water help form rust.</p>
                    <div className={s.solution}>
                      <strong>Solution</strong>
                      <p>Iron reacts with oxygen and water to form hydrated iron oxides.</p>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </div>

        <div className={`${s.expand} ${s.enter}`} style={delay(P.followUp)}>
          <div>
            <div className={s.followUp}>
              <span><strong>Weak topic</strong> · Corrosion</span>
              <span className={s.followUpButton}>Practice Weak Topics</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
