import { neueNotiz, trageEin, setzeStatus, parseBuch, letzteTage, type Status } from '../src/kern.ts';
const T = `# § 1 Prolegomena
1.1 Begriff der Dogmatik 1
1.2 Schrift und Tradition 25
1.3 Glaube und Vernunft 61
# § 2 Gotteslehre
2.1 Wesen und Eigenschaften Gottes 89
2.2 Trinitätslehre 141
# § 3 Schöpfung und Mensch
3.1 Schöpfung und Vorsehung 213
3.2 Sünde 261
# § 4 Christologie
4.1 Person Christi 301
4.2 Zwei-Naturen-Lehre 353
4.3 Versöhnung 385
# § 5 Soteriologie
5.1 Rechtfertigung 441
5.2 Heiligung 491
# § 6 Ekklesiologie und Sakramente
6.1 Kirche 521
6.2 Taufe 571
6.3 Abendmahl 597
# § 7 Eschatologie
7.1 Tod und Auferstehung 641
7.2 Vollendung 681`;
export function beispiel(heute: string): string {
  const tage = letzteTage(heute, 30);
  let t = neueNotiz(T, { seiten: 710 });
  const id = (n: string) => parseBuch(t).abschnitte.find((a) => a.titel.startsWith(n))!.id;
  const s: [number, string, number, string, number, number][] = [
    [1, '20:30', 45, '1.1', 1, 14], [2, '21:00', 30, '1.1', 15, 24], [5, '20:15', 60, '4.2', 353, 364], [6, '07:15', 25, '4.2', 360, 366],
    [8, '20:40', 80, '4.2', 365, 384], [10, '15:00', 90, '2.2', 141, 170], [11, '20:30', 55, '4.2', 353, 370], [13, '21:10', 50, '2.2', 171, 190],
    [15, '09:30', 70, '4.2', 371, 384], [17, '20:00', 40, '5.1', 441, 460], [18, '20:30', 65, '5.1', 461, 490], [20, '07:00', 20, '6.3', 597, 604],
    [22, '20:15', 75, '4.1', 301, 330], [23, '22:00', 35, '4.1', 331, 340], [25, '20:30', 50, '5.1', 441, 465], [27, '14:30', 100, '4.2', 353, 384],
    [28, '20:45', 30, '1.2', 25, 38], [29, '07:20', 25, '6.3', 605, 612]];
  for (const [tag, zeit, minuten, n, von, bis] of s) t = trageEin(t, { datum: tage[tag]!, zeit, minuten, seiten: { von, bis }, abschnitt: id(n) });
  for (const [n, st] of [['1.1', 'x'], ['4.2', '>'], ['5.1', 'x'], ['2.2', '/'], ['4.1', '/'], ['1.2', '/'], ['6.3', '/']] as [string, Status][]) t = setzeStatus(t, id(n), st);
  return t;
}
