package dev.bowbot;

import java.util.ArrayList;
import java.util.List;

/**
 * Persian/Arabic text normalisation used to match shop GUI names.
 *
 * <p>Deliberately free of Minecraft imports so it can be unit tested with a
 * plain {@code javac} + {@code java} run (see
 * {@code src/test/java/dev/bowbot/PersianTextTest.java}).
 *
 * <p>Why this exists: on a Persian server two names can render identically but
 * use different code points, e.g.
 * <ul>
 *   <li>Arabic yeh {@code ي} (U+064A) vs Persian yeh {@code ی} (U+06CC)</li>
 *   <li>Arabic kaf {@code ك} (U+0643) vs Persian kaf {@code ک} (U+06A9)</li>
 *   <li>invisible bidi marks (RLM/LRM/RLE/PDF), ZWNJ, tatweel and diacritics -
 *       frequently inserted <i>inside</i> a word</li>
 *   <li>Arabic-Indic {@code ٦٤} vs Persian {@code ۶۴} vs ASCII {@code 64} digits</li>
 * </ul>
 */
public final class PersianText {

	private PersianText() {
	}

	/** True for characters that occupy no visible space (bidi marks, ZWNJ, ...). */
	public static boolean isInvisible(char c) {
		return c == '\u200B'          // zero width space
				|| c == '\u200C'      // ZWNJ (نیم‌فاصله)
				|| c == '\u200D'      // ZWJ
				|| c == '\u200E'      // LRM
				|| c == '\u200F'      // RLM
				|| c == '\u202A' || c == '\u202B' || c == '\u202C'
				|| c == '\u202D' || c == '\u202E'
				|| c == '\u2066' || c == '\u2067' || c == '\u2068' || c == '\u2069'
				|| c == '\uFEFF'
				|| c == '\u0640'                      // tatweel (کشیدگی)
				|| (c >= '\u064B' && c <= '\u0652')   // Arabic diacritics
				|| c == '\u0670';
	}

	/** Folds one character into its canonical Persian form. */
	public static char fold(char c) {
		switch (c) {
			case '\u064A', '\u0649', '\u06D2':  // ي / ى / ے
				return '\u06CC';                // ی
			case '\u0643':                      // ك
				return '\u06A9';                // ک
			case '\u0629', '\u06C0':            // ة / ۀ
				return '\u0647';                // ه
			case '\u0622', '\u0623', '\u0625':  // آ / أ / إ
				return '\u0627';                // ا
			case '\u0624':                      // ؤ
				return '\u0648';                // و
			default:
				break;
		}
		if (c >= '\u0660' && c <= '\u0669') {    // Arabic-Indic digits
			return (char) ('0' + (c - '\u0660'));
		}
		if (c >= '\u06F0' && c <= '\u06F9') {    // Persian digits
			return (char) ('0' + (c - '\u06F0'));
		}
		return c;
	}

	/**
	 * Canonical form: invisible characters removed, letters/digits folded, runs
	 * of whitespace collapsed, no leading/trailing whitespace.
	 * Also drops Minecraft colour codes ({@code §x}).
	 */
	public static String normalize(String text) {
		if (text == null || text.isEmpty()) {
			return "";
		}
		StringBuilder out = new StringBuilder(text.length());
		boolean lastWasSpace = false;
		for (int i = 0; i < text.length(); i++) {
			char c = text.charAt(i);
			if (c == '\u00A7') {
				// Skip the colour code character itself; the code letter is
				// just a normal char and does not hurt matching.
				continue;
			}
			if (isInvisible(c)) {
				continue;
			}
			c = fold(c);
			if (c == ' ' || c == '\t' || c == '\n' || c == '\r') {
				if (lastWasSpace || out.length() == 0) {
					continue;
				}
				lastWasSpace = true;
				out.append(' ');
				continue;
			}
			lastWasSpace = false;
			out.append(c);
		}
		return out.toString().strip();
	}

	/** Canonical form with every whitespace character removed. */
	public static String compact(String text) {
		String normalized = normalize(text);
		StringBuilder out = new StringBuilder(normalized.length());
		for (int i = 0; i < normalized.length(); i++) {
			char c = normalized.charAt(i);
			if (!Character.isWhitespace(c)) {
				out.append(c);
			}
		}
		return out.toString();
	}

	/**
	 * Keywords worth trying for a category name: every word with 3+ characters
	 * (except "و") plus a few server synonyms.
	 */
	public static List<String> keywordsOf(String categoryName) {
		List<String> keywords = new ArrayList<>();
		String compactName = compact(categoryName);
		if (compactName.contains(compact("معدن"))) {
			keywords.add(compact("معدن"));
			keywords.add("mining");
			keywords.add("mine");
			keywords.add(compact("ماین"));
		}
		if (compactName.contains(compact("هیولا")) || compactName.contains(compact("دراپ"))) {
			keywords.add(compact("هیولا"));
			keywords.add(compact("دراپ"));
			keywords.add("monster");
			keywords.add("drop");
			keywords.add(compact("ماب"));
		}
		for (String word : normalize(categoryName).split("\\s+")) {
			String w = compact(word);
			if (w.length() >= 3 && !w.equals(compact("و")) && !keywords.contains(w)) {
				keywords.add(w);
			}
		}
		return keywords;
	}

	/** True when the compacted text contains at least one of the keywords. */
	public static boolean hitAnyKeyword(String compactText, List<String> keywords) {
		for (String keyword : keywords) {
			if (!keyword.isEmpty() && compactText.contains(keyword)) {
				return true;
			}
		}
		return false;
	}
}
