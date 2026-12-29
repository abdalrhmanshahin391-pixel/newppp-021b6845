import assert from "node:assert/strict";
import test from "node:test";
import {
  koreanOrders,
  koreanSound,
  koreanSoundLine,
  koreanText,
  sameKoreanSentence,
  withoutKorean,
} from "./korean.ts";
import { gapIn } from "./path-words.ts";

test("Korean is known by its letters, whole syllables or alone", () => {
  assert.ok(koreanText("안녕"));
  assert.ok(koreanText("ㄱ = g"));
  assert.ok(!koreanText("مرحبا hello 日本 かな Բարև"));
});

test("a word is written in Latin letters the way it is heard", () => {
  const said: [string, string][] = [
    ["안녕하세요, 저는 리나예요.", "annyeonghaseyo, jeoneun rinayeyo."],
    // The last letter goes on to the next vowel.
    ["읽어요", "ilgeoyo"],
    ["앉아요", "anjayo"],
    ["꽃이", "kkochi"],
    ["없어요", "eopseoyo"],
    ["있어요", "isseoyo"],
    ["강아지", "gangaji"],
    // … and closes the syllable without one.
    ["꽃", "kkot"],
    ["옷", "ot"],
    ["값", "gap"],
    ["여덟", "yeodeol"],
    ["읽고", "ilgo"],
    ["닭고기", "dakgogi"],
    // Before ㄴ, ㅁ and ㄹ.
    ["감사합니다", "gamsahamnida"],
    ["한국말", "hangungmal"],
    ["먹는", "meongneun"],
    ["종로", "jongno"],
    ["협력", "hyeomnyeok"],
    ["신라", "silla"],
    ["설날", "seollal"],
    ["몰라요", "mollayo"],
    // ㅎ.
    ["좋아요", "joayo"],
    ["좋고", "joko"],
    ["좋습니다", "joseumnida"],
    ["많이", "mani"],
    ["싫어요", "sireoyo"],
    ["괜찮아요", "gwaenchanayo"],
    ["축하해요", "chukahaeyo"],
    ["못해요", "motaeyo"],
    ["닫혀요", "dachyeoyo"],
    ["전화", "jeonhwa"],
    // ㄷ and ㅌ before 이.
    ["같이", "gachi"],
    ["붙여요", "buchyeoyo"],
    // Said otherwise than written.
    ["서울역", "seoullyeok"],
    ["기차역", "gichayeok"],
    ["열여섯", "yeollyeoseot"],
    ["열일곱", "yeorilgop"],
    ["스물여덟", "seumullyeodeol"],
    ["서른일곱", "seoreunnilgop"],
    ["십육", "simnyuk"],
    ["생산량", "saengsannyang"],
    ["맛없어요", "madeopseoyo"],
    ["맛있어요", "masisseoyo"],
  ];
  for (const [text, latin] of said) assert.equal(koreanSound(text), latin, text);
});

test("the line under a text: none for a syllable alone, which is what a letters question asks", () => {
  assert.equal(koreanSoundLine("저는 학생이에요."), "jeoneun haksaengieyo.");
  assert.equal(koreanSoundLine("나무"), "namu");
  assert.equal(koreanSoundLine("가"), "");
  assert.equal(koreanSoundLine("ㄱ"), "");
  assert.equal(koreanSoundLine("hello مرحبا"), "");
});

test("a noun is found with its particle or «to be» written onto it, and only then", () => {
  const found = (sentence: string, word: string) => {
    const gap = gapIn(sentence, word);
    return gap && `${gap.before}[${gap.found}]${gap.after}`;
  };
  assert.equal(found("제 친구가 와요.", "친구"), "제 [친구]가 와요.");
  assert.equal(found("저는 학생이에요.", "학생"), "저는 [학생]이에요.");
  assert.equal(found("친구들에게서만 들었어요.", "친구"), "[친구]들에게서만 들었어요.");
  assert.equal(found("집에서는 쉬어요.", "집"), "[집]에서는 쉬어요.");
  assert.equal(found("나무에 새가 있어요.", "나무"), "[나무]에 새가 있어요.");
  assert.equal(found("저는 학교에 가요.", "가요"), "저는 학교에 [가요].");
  // The word itself comes before the same letters with something onto them.
  assert.equal(found("물이 아니라 물 한 잔이요.", "물"), "물이 아니라 [물] 한 잔이요.");
  // Another word that only begins alike is not the word.
  assert.equal(found("나무가 커요.", "나"), null);
  assert.equal(found("학생증을 주세요.", "학생"), null);
  assert.equal(found("친구가 와요.", "구가"), null);
});

test("a simple sentence may change the places of its phrases, never of its verb or its topic", () => {
  const orders = (text: string) =>
    (koreanOrders(text.split(" ")) ?? []).slice(1).map((order) => order.join(" "));
  assert.deepEqual(orders("저는 아침에 커피를 마셔요."), ["저는 커피를 아침에 마셔요."]);
  // What describes a noun stays before it, what counts it stays before the verb.
  assert.deepEqual(orders("맛있는 빵을 시장에서 샀어요."), ["시장에서 맛있는 빵을 샀어요."]);
  assert.deepEqual(orders("저는 사과를 두 개 샀어요."), []);
  assert.deepEqual(orders("이 책은 제 책이에요."), []);
  // Two clauses keep their order.
  assert.deepEqual(orders("비가 와서 집에 있었어요."), []);
  const sentence = "저는 아침에 커피를 마셔요.".split(" ");
  assert.ok(sameKoreanSentence("저는 커피를 아침에 마셔요.".split(" "), sentence));
  assert.ok(!sameKoreanSentence("저는 마셔요. 커피를 아침에".split(" "), sentence));
});

test("a question shows a verb's meaning without its dictionary form", () => {
  assert.equal(withoutKorean("يذهب (가다)"), "يذهب");
  assert.equal(withoutKorean("go (가다)"), "go");
  assert.equal(withoutKorean("مع السلامة (لمن يغادر)"), "مع السلامة (لمن يغادر)");
  assert.equal(withoutKorean("يتعلّم (بجدّ) (배우다)"), "يتعلّم (بجدّ)");
  assert.equal(withoutKorean("(가다)"), "(가다)");
});
