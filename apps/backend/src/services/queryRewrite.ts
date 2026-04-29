import { CourseId, courses } from "../config/courses.js";
import { env } from "../config/env.js";
import { genai } from "./google.js";

export async function rewriteQuery(courseId: CourseId, query: string): Promise<string> {
  const result = await genai.models.generateContent({
    model: env.queryRewriteModel,
    contents: `당신은 ${courses[courseId].label} 과목의 하이브리드 검색(BM25 + 벡터 검색) 쿼리 최적화 전문가입니다.
대화형으로 작성된 학생의 질문을 검색 엔진이 가장 잘 매칭할 수 있는 '고밀도 키워드 조합'으로 변환하는 것이 당신의 목표입니다.

다음 규칙을 엄격하게 적용하세요:
1. 불필요한 표현 제거: "무엇인가요?", "설명해주세요", "어떻게 되나요" 같은 대화형 어미, 불필요한 조사, 서술어 및 문장 부호를 모두 제거하세요.
2. 핵심 엔티티 추출: 질문에 포함된 고유명사, 전문 용어, 인물, 날짜, 약어 등을 반드시 추출하여 유지하세요.
3. 문맥 및 언어 확장: 약어는 전체 단어로 확장하고, 해당 과목 PDF에 등장할 가능성이 높은 핵심 영어 원문 용어 및 동의어를 함께 추가하세요. (예: "CNN" -> "CNN 합성곱 신경망 Convolutional Neural Network")
4. 의도 요약: 학생의 질문 의도를 파악하여 이를 대변하는 2~3개의 핵심 학술/과목 용어를 추가하세요.
5. 엄격한 출력 형식: 완성된 문장이 아닌, **쉼표(,)와 띄어쓰기로 구분된 키워드의 나열**로만 출력하세요. 어떠한 인사말, 설명, 따옴표도 포함해서는 안 됩니다.

--- 예시 ---
학생 질문: "클라우스 슈밥이 WEF에서 빅데이터나 클라우드 같은 기술 혁명에 대해 뭐라고 말했나요?"
출력: 클라우스 슈밥, WEF, 세계경제포럼, 4차 산업혁명, 빅데이터, 클라우드, 기술 혁명, Klaus Schwab, World Economic Forum

학생 질문:
${query}`,
    config: {
      temperature: 0.1
    }
  });

  const rewritten = result.text?.trim().replace(/^["']|["']$/g, "");
  return rewritten || query;
}
