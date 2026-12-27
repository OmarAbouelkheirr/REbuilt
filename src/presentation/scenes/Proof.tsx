import { HUB_TEST, RESPONSIBLE } from '../content';
import { Icon } from './Inside';
import { at, Card, Head } from './kit';

/** How HUB did in our own test, on the server the game uses. */
function Numbers() {
  return (
    <div className="pz-full is-results">
      <Head sub={HUB_TEST.sub}>HUB بالأرقام</Head>
      <Card delay={0.3} className="pz-exam">
        <table>
          <thead>
            <tr>
              <th>اختبرنا إيه؟</th>
              <th>إزاي؟</th>
              <th>النتيجة</th>
            </tr>
          </thead>
          <tbody>
            {HUB_TEST.rows.map((r, i) => (
              <tr key={r.what} className={r.key ? 'is-on' : ''} style={at(0.7 + i * 0.6)}>
                <th scope="row">{r.what}</th>
                <td>{r.how}</td>
                <td>
                  <b dir="ltr">{r.result}</b>
                  <span>{r.count}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="pz-under" style={at(0.9 + HUB_TEST.rows.length * 0.6)}>
        {HUB_TEST.under}
      </p>
    </div>
  );
}

/** What protects the learner, what we keep about a child, and what the system still cannot do. */
function Responsible() {
  return (
    <div className="pz-full is-results">
      <Head sub="Responsible AI: بنحمي إيه، وبنحفظ إيه، ولسه ناقصنا إيه">الأمان والحدود</Head>
      <div className="pz-care">
        {RESPONSIBLE.map((c, i) => (
          <Card key={c.title} delay={0.4 + i * 1.4} className={c.limits ? 'is-on' : ''}>
            <h2>
              <Icon name={c.icon} />
              {c.title}
            </h2>
            <ul>
              {c.points.map(([a, b], j) => (
                <li key={a} style={at(0.8 + i * 1.4 + j * 0.3)}>
                  <b>{a}</b>
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function Proof({ step }: { step: number }) {
  return step === 0 ? <Numbers /> : <Responsible />;
}
