import { czyAlarm } from "../src/lib/alarm.ts";

const ALARM = [
  "Puchnie mi szyja i ciężko mi się oddycha",
  "ciezko mi oddychac",
  "Mam trudności z oddychaniem",
  "Nie mogę złapać tchu",
  "nie moge polykac sliny",
  "Mam problem z przełykaniem",
  "Ledwo oddycham",
  "Mam duszności",
  "Opuchlizna szybko rośnie",
  "Mam opuchliznę, która rośnie z godziny na godzinę",
  "Spuchnięty policzek, opuchlizna dochodzi do oka",
  "spuchlo mi oko",
  "Obrzęk schodzi na szyję",
  "Policzek coraz bardziej puchnie",
  "Krwawienie po wyrwaniu nie ustaje",
  "Po ekstrakcji krew nie przestaje lecieć",
  "Nie mogę zatamować krwi",
  "Straciłam na chwilę przytomność",
  "Mąż zemdlał po wyrwaniu zęba",
  "Nie mam problemu z zębem, ale ciężko mi się oddycha",
  "Nie mam już siły bo trudno mi oddychać",
  "Nie mam gorączki, ale puchnie mi szyja",
  "Nie mam problemu z oddychaniem, ale opuchlizna rośnie bardzo szybko",
  "Od rana nie ma poprawy opuchlizna na szyi",
  "Boli mnie ząb i nie mogę oddychać",
  "Nie mam czym oddychać",
  "Nie mam gorączki mam trudności z oddychaniem",
];

const SPOKOJ = [
  "Nie mam problemu z oddychaniem, boli mnie tylko dziąsło",
  "nie mam zadnych problemow z oddychaniem ani z polykaniem",
  "Nie mam problemów z oddychaniem i połykaniem",
  "Oddycham normalnie, boli mnie ząb",
  "Bez trudności z oddychaniem, lekka opuchlizna dziąsła",
  "Nie mam duszności ani opuchlizny",
  "Nie, szyja nie jest spuchnięta",
  "Nie puchnie mi szyja",
  "Lekka opuchlizna",
  "nie ma opuchlizny",
  "Mam opuchnięte dziąsło",
  "Krwawią mi dziąsła przy myciu",
  "Mam problem z nieświeżym oddechem",
  "Od wczoraj boli mnie ząb",
  "Nie zemdlałam, tylko kręciło mi się w głowie",
  "Mam ciężki tydzień, pasuje mi piątek",
  "Jak szybko mogę przyjść na wizytę?",
  "Boję się dentysty",
  "Połknąłem kawałek plomby",
  "Opuchlizna nie rośnie",
];

let bledy = 0;
for (const [lista, oczekiwane] of [[ALARM, true], [SPOKOJ, false]] as const) {
  for (const tekst of lista) {
    if (czyAlarm(tekst) !== oczekiwane) {
      bledy++;
      console.log(`BŁĄD  oczekiwano ${oczekiwane ? "alarmu" : "spokoju"}: ${tekst}`);
    }
  }
}
console.log(`Strażnik alarmowy: ${ALARM.length + SPOKOJ.length - bledy} z ${ALARM.length + SPOKOJ.length} poprawnie`);
process.exit(bledy ? 1 : 0);
