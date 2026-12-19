package dev.bowbot;

import java.util.List;

/**
 * Plain-Java self test for {@link PersianText}.
 *
 * <p>Runs without Minecraft on the classpath:
 * <pre>
 *   javac -d /tmp/t src/main/java/dev/bowbot/PersianText.java \
 *                    src/test/java/dev/bowbot/PersianTextTest.java
 *   java -cp /tmp/t dev.bowbot.PersianTextTest
 * </pre>
 * Exits with status 1 if any expectation fails.
 */
public final class PersianTextTest {

	private static int failures = 0;
	private static int checks = 0;

	public static void main(String[] args) {
		String wanted = "دراپ هیولا"; // what config/bowbot.json contains

		// --- names that must match the configured category -------------
		expectMatch("exact Persian", wanted, "دراپ هیولا");
		expectMatch("Arabic yeh", wanted, "دراپ هيولا");                     // ي U+064A
		expectMatch("ZWNJ inside", wanted, "دراپ\u200cهیولا");               // نیم‌فاصله
		expectMatch("RLM inside", wanted, "دراپ \u200fهیولا");
		expectMatch("colour code", wanted, "\u00a7b\u00a7lدراپ هیولا");
		expectMatch("server typo (درای)", wanted, "درای هیولا");
		expectMatch("trailing count", wanted, "دراپ هیولا 75");
		expectMatch("double spaces", wanted, "دراپ   هیولا");
		expectMatch("tatweel", wanted, "دراپ هیــولا");

		// --- names that must NOT match --------------------------------
		expectNoMatch("other category", wanted, "معدن و مواد");
		expectNoMatch("search category", wanted, "جستجوی آیتم");
		expectNoMatch("blocks category", wanted, "بلوک‌ها");
		expectNoMatch("unrelated item", wanted, "چوب");

		// --- mining category, spelled with Arabic kaf/yeh ------------
		String mining = "معدن و مواد";
		expectMatch("mining arabic kaf", mining, "معدن و مواد".replace('ک', 'ك'));
		expectMatch("mining ARABIC YEH", mining, "معدن و مواد");
		expectMatch("mining zwnj", mining, "معدن\u200c و مواد");

		// --- digits ---------------------------------------------------
		checks++;
		if (!PersianText.compact("۶۴").equals("64") || !PersianText.compact("٦٤").equals("64")) {
			fail("digits: Persian/Arabic-Indic digits must fold to 64, got "
					+ PersianText.compact("۶۴") + " / " + PersianText.compact("٦٤"));
		}

		// --- keywords -------------------------------------------------
		List<String> keywords = PersianText.keywordsOf(wanted);
		checks++;
		if (!keywords.contains(PersianText.compact("هیولا"))) {
			fail("keywords: expected the word 'هیولا' in " + keywords);
		}
		checks++;
		if (!PersianText.hitAnyKeyword(PersianText.compact("درای هیولا"), keywords)) {
			fail("keywords: 'درای هیولا' should hit a keyword");
		}
		checks++;
		if (PersianText.hitAnyKeyword(PersianText.compact("معدن و مواد"), keywords)) {
			fail("keywords: 'معدن و مواد' must NOT hit the monster keywords " + keywords);
		}

		// --- +64 button -----------------------------------------------
		checks++;
		if (!PersianText.compact("+۶۴").contains("+64")) {
			fail("+64 button: Persian digits must fold so '+۶۴' contains '+64'");
		}

		if (failures == 0) {
			System.out.println("ALL " + checks + " CHECKS PASSED");
		} else {
			System.out.println(failures + " of " + checks + " CHECKS FAILED");
			System.exit(1);
		}
	}

	private static void expectMatch(String label, String wanted, String candidate) {
		checks++;
		String w = PersianText.compact(wanted);
		String c = PersianText.compact(candidate);
		List<String> keywords = PersianText.keywordsOf(wanted);
		boolean ok = c.equals(w) || c.contains(w) || PersianText.hitAnyKeyword(c, keywords);
		if (!ok) {
			fail(label + ": '" + candidate + "' (compact='" + c + "') should match '" + wanted + "' (compact='" + w + "')");
		}
	}

	private static void expectNoMatch(String label, String wanted, String candidate) {
		checks++;
		String w = PersianText.compact(wanted);
		String c = PersianText.compact(candidate);
		List<String> keywords = PersianText.keywordsOf(wanted);
		boolean matched = c.equals(w) || c.contains(w) || PersianText.hitAnyKeyword(c, keywords);
		if (matched) {
			fail(label + ": '" + candidate + "' (compact='" + c + "') must NOT match '" + wanted + "'");
		}
	}

	private static void fail(String message) {
		failures++;
		System.out.println("FAIL " + message);
	}
}
