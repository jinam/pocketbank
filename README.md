# PocketBank

Česká rodinná evidence kapesného pro jednu rodinu. Peníze zůstávají u rodiče. Aplikace zaznamenává pohyby v Kč a neprovádí bankovní převody.

## Místní ukázka

Potřebujete Node.js 22.20+, npm a PostgreSQL s lokálním socketem v /tmp a přístupem pro aktuálního uživatele.

```sh
npm ci
createdb pocketbank_demo # jen před prvním spuštěním
npm run dev
```

Otevřete http://127.0.0.1:5173 a stiskněte Rodič nebo Dítě. Účty rodic, eliska a matej mají v ukázce heslo pocket-demo. Změny v ukázce se ukládají do pocketbank_demo. Používejte pouze fiktivní údaje. Vývojový server má běžet jen na vašem počítači, bez proměnné DATABASE_URL.

## Pravidla

- Rodič zakládá účty, nastavuje částky a sazby, mění hesla dětí a zapisuje vklady a výběry. Výběr nesmí překročit zůstatek. Chybný zápis opravte opačným pohybem s poznámkou.
- Dítě vidí svůj účet a může upravit svůj spořicí cíl. Cíl je nepovinný. Dítě i rodič ho mohou zrušit přes **Upravit → Odebrat cíl**. Cíl porovnává cenu s celým zůstatkem, peníze neblokuje.
- Kapesné se připisuje 1. dne měsíce. Při založení lze připsat i aktuální měsíc s datem prvního dne. Výchozí částka je 600 Kč.
- Po skončení posledního dne v časovém pásmu Europe/Prague se nejprve zapíše úrok ke konci uzavřeného měsíce. Následuje nové kapesné. Výchozí sazba je 1,5 % měsíčně. Částky se ukládají v haléřích, úrok se zaokrouhluje na nejbližší haléř, půl nahoru.
- Změny nastavení se vztahují na budoucí zápisy. Kalendář se dopočítá před každou operací přihlášeného uživatele a při pravidelné úloze. Netlify spouští úlohu ve 22.05 a 23.05 UTC kvůli letnímu a zimnímu času. Lokální ukázka kontroluje kalendář jednou za minutu, pokud běží server. Otevřený přehled pro aktualizaci obnovte.
- Kalkulačka bere první zůstatek včetně kapesného za aktuální měsíc. Při zadání 600 Kč, dalších 600 Kč měsíčně a 1,5 % vychází po 12 uzávěrkách 7 942,11 Kč.

## Vlastní instance na Netlify

Použijte přihlášenou Netlify CLI 27.31.0 a nový projekt na bezplatném tarifu. Přístup k Netlify potvrďte ve vlastním prohlížeči. Pokud je projekt už připojený, vynechte příkaz sites:create.

```sh
netlify status
netlify sites:create
node server/first-deploy.js
```

Netlify při produkčním nasazení zpracuje SQL migraci v netlify/database/migrations. Funkce používají NETLIFY_DB_URL. Na Netlify není potřeba vyplňovat DATABASE_URL ani heslo. Příkaz npm run setup je určen pro vlastní externí PostgreSQL mimo Netlify Database.

1. První nasazení vytvoří soubor s náhodným heslem v ~/.pocketbank. Cestu vypíše do terminálu. Heslo si bezpečně uložte do správce hesel a po ověření přihlášení místní kopii odstraňte.
2. Přihlaste se jako rodic ještě před dalším nasazením. První přihlášení vytvoří účet v databázi z otisku hesla dostupného pouze v první verzi. Opakované spuštění skriptu nemění heslo existujícího účtu. Obnova hesla e-mailem není k dispozici.
3. Pro další aktualizace použijte `netlify deploy --prod`. Ověřte zbývající kredity před nasazením. Projekt nevyžaduje GitHub.
4. Vývojovou databázi ani soubory v .local nezveřejňujte.
5. Po nasazení zkontrolujte HTTPS, přihlášení rodiče, založení dětského účtu a záznamy funkce monthly. Pro instalaci na telefonu použijte Přidat na plochu v Safari nebo Instalovat aplikaci v Chromu. Přístup k datům vyžaduje internet.
6. Zajistěte pravidelné zálohy databáze a ověřte obnovu do oddělené databáze. Pro ruční export lze použít pg_dump -Fc. Zálohy obsahují osobní údaje a relace, ukládejte je šifrovaně mimo repozitář. Před zpřístupněním obnovené kopie vymažte relace z tabulky sessions.

## Kontrola

```sh
npm test
TEST_DATABASE_URL="postgres://$(whoami)@localhost/pocketbank_demo" npm test
npm run build
```

Bez TEST_DATABASE_URL se spustí pouze výpočty. Integrační test vyžaduje oprávnění vytvořit vlastní dočasné schéma, které po testu odstraní. Používejte vývojovou databázi. Produkční statické soubory vzniknou ve složce dist. Samotné statické soubory vyžadují ještě serverové funkce a databázi.

### Spuštění na tomto Macu

Dvojklik na PocketBank.command otevře místní ukázku ve výchozím prohlížeči. Pokud server neběží, spustí se přes launchctl pro aktuální přihlášení do macOS. K zastavení použijte `launchctl remove local.pocketbank.demo`. Před samostatným spuštěním přes npm run dev tuto službu zastavte.
