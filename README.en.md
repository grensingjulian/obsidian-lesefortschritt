# Lesefortschritt for Obsidian

[Deutsch](README.md) · **English**

*Lesefortschritt* is German for "reading progress". The plugin is for anyone who reads textbooks, commentaries and articles, and not always from cover to cover. It shows which chapters you have read, how much time you spent on them and what comes next. Everything is stored in ordinary notes in your vault, on phone, tablet and computer.

![Home screen, book, Bible reading and statistics on an iPhone](docs/overview.png)

## Getting started

1. **Install.** Under Settings → Community plugins, install and enable **BRAT**. In BRAT, choose "Add beta plugin" and enter `grensingjulian/obsidian-lesefortschritt`. Then enable "Lesefortschritt".
2. **Switch to English.** Open the plugin's settings and turn on the first switch, "Englisch (English)".
3. **Open.** Tap the book icon in the ribbon, or search for "Lesefortschritt" in the command palette.
4. **Add a book.** A title is enough. With the ISBN, the plugin can look up the author, page count and cover.
5. **Read.** Start the timer from the book. When you are done, tap "Finish" and enter the last page you read.

Without BRAT: copy `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/grensingjulian/obsidian-lesefortschritt/releases/latest) to `YourVault/.obsidian/plugins/lesefortschritt/`.

## What it can do

- **Books:** Progress for each chapter, weighted by pages. Also works with e-books, audiobooks, articles and essays in edited volumes.
- **Reading time:** The timer keeps running even when Obsidian is closed. You can add forgotten sessions later and correct wrong ones.
- **Notes:** Thoughts, quotes, questions, theses and definitions, with page, Bible reference and keywords.
- **Export:** Quotes with their source, references, BibTeX, Anki flashcards, and reading times as CSV.
- **Planning:** Set a deadline for an exam, sermon or seminar, and the plugin works out how many pages a day you need. A deadline can include chapters from your books, parts of the Bible, or both.
- **Bible:** Reading plans for a year, a single book or your own selection. A map of all 66 books shows which chapters you have read, how often and when. While reading, you can write down thoughts, quotes and questions on a verse, chapter or book, and record which translation you used. You can turn this section off in the settings.
- **Statistics:** Reading calendar, reading goals, time by topic and book, and a review of the year.

## Privacy

Nothing goes online by itself. The plugin only connects to the internet when you tap one of these:

- **ISBN lookup:** sends the ISBN to the German National Library and Open Library, which also provide the covers.
- **DOI lookup:** sends the DOI to Crossref, or otherwise to doi.org. For books and chapters, a cover lookup by ISBN may follow.
- **Photo scanning:** optional. You can copy the prompt into the Claude app yourself, or use your own Claude API key. With a key, the photos you select are sent to Anthropic and use your API credit. The key is stored unencrypted on your device, not in your vault.

## Help improve the English version

The translation still needs review. If something sounds odd or is wrong, please [open an issue](https://github.com/grensingjulian/obsidian-lesefortschritt/issues) with the current text and your suggestion. All English texts are in [`src/englisch.ts`](src/englisch.ts). Bug reports and ideas are welcome too.

The [full README](README.md) and the documentation in `docs/` are in German.

## License

[MIT](LICENSE), © 2026 Julian Grensing
