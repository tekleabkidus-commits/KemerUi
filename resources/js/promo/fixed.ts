/**
 * The short lines that every card has around the words of its design. A brand
 * can write its own in Promo codes › Settings. An empty one keeps the line here.
 * The keys are also listed in the promo contract.
 */
export const fixed = {
    bonus: "ቦነስ",
    ends: "የሚያበቃው በ",
    starts: "ይጀምራል",
    days: "ቀን",
    hours: "ሰዓት",
    minutes: "ደቂቃ",
    seconds: "ሰከንድ",
    copy: "ኮፒ",
    copy_done: "ኮፒ ሆኗል",
    copy_hand: "ኮዱን ይጫኑ",
    enter: "ኮዱን ማስገቢያ",
    load: "በማስገባት ላይ…",
    ok: "ተሳክቷል!",
    ok_line: "ቦነስዎ ገብቷል።",
    used: "ይህን ኮድ አስቀድመው ተጠቅመዋል።",
    expired: "ይህ ኮድ አብቅቷል።",
    fail: "ኮዱ አልሰራም።",
    fail_line: "ከዚህ በፊት ተጠቅመውበት ሊሆን ይችላል።",
    deposit: "ይህ ቦነስ ለቀመር ቋሚ ደንበኞች ብቻ ነው።",
    deposit_line: "የቀመር ደንበኛ ይሁኑ። የሚቀጥለው ቦነስ ተካፋይ እንዲሆኑ",
    deposit_go: "ዲፖዚት ያድርጉ",
    login: "መጀመሪያ ይግቡ።",
    login_line: "ከገቡ በኋላ እንደገና «ስጠኝ» ይጫኑ።",
    site: "ውጤቱን በድረ ገጹ መስኮት ይመልከቱ።",
    copied: "ኮዱ ኮፒ ተደርጓል።",
    copied_line: "በሚከፈተው ሳጥን ውስጥ ይለጥፉት።",
    manual: "ኮዱን ተጭነው ኮፒ ያድርጉ።",
    player: "የተጫዋች መለያ",
    know: "ይህን ያውቃሉ?",
    only: "በ{count} ውድድሮች ብቻ",
    only_title: "የሚሰራባቸው {count} ውድድሮች",
    close: "ዝጋ",
    over: "ቦነሱ አልቋል",
    over_all: "{count} ተጫዋቾች ተጠቅመውበታል",
    had: "ይህን ቦነስ ወስደዋል",
};
export type Fixed = keyof typeof fixed;
/** What each line is, for the person who edits it. */
export const fixedNames: [string, [Fixed, string][]][] = [
    ["Features", [["know", "Above the name of the feature"], ["only", "When it counts only in some competitions. {count} turns into how many"], ["only_title", "Above the list of the competitions"], ["close", "Closes that list, for people who hear the page"]]],
    ["After a code", [["over", "The code is over"], ["over_all", "The code is used up, second line. {count} turns into how many players it was for"], ["had", "This player has redeemed the code"]]],
    ["Gift box", [["bonus", "On the box that opens"]]],
    ["Countdown", [["ends", "Before the time left"], ["starts", "After the start of the next code"], ["days", "Days"], ["hours", "Hours"], ["minutes", "Minutes"], ["seconds", "Seconds"]]],
    ["Buttons and labels", [["copy", "Copy button"], ["copy_done", "Copy button, when it worked"], ["copy_hand", "Copy button, when it did not"], ["enter", "Button to the redeem page"], ["player", "Player ID"]]],
    ["After Redeem", [["load", "While it is sent"], ["ok", "It worked"], ["ok_line", "It worked, second line"], ["fail", "It didn’t work"], ["fail_line", "It didn’t work, second line"], ["used", "Already used"], ["expired", "Expired"], ["deposit", "Needs a deposit first. Write {amount} where the money that the website asks for should stand"], ["deposit_line", "Needs a deposit, second line"], ["deposit_go", "Button to the deposit page"], ["login", "Not signed in"], ["login_line", "Not signed in, second line"], ["site", "Another answer"], ["copied", "Code copied"], ["copied_line", "Code copied, second line"], ["manual", "Copy it by hand"]]],
];

let own: Partial<Record<Fixed, string>> = {};
/** Draw with these lines from now on. One frame, and one Studio page, is of one brand. */
export const setFixed = (lines?: Partial<Record<Fixed, string>> | null) => void (own = lines || {});
/** A line as text that is safe inside HTML. */
export const say = (key: Fixed) =>
    (own[key]?.trim() || fixed[key]).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
