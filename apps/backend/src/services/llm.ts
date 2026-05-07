import { CourseId, courses } from "../config/courses.js";
import { env } from "../config/env.js";
import { ChatModelId } from "../config/chatModels.js";
import { genai } from "./google.js";
import { RetrievedChunk } from "./retrieval.js";

export async function answerFromContext(
  courseId: CourseId,
  question: string,
  chunks: RetrievedChunk[],
  chatModel: ChatModelId
): Promise<string> {
  const context = chunks
    .map((chunk, index) => {
      const score =
        typeof chunk.hybridScore === "number" ? `, relevance ${chunk.hybridScore.toFixed(3)}` : "";
      return `[Source ${index + 1}: ${chunk.fileName}, chunk ${chunk.chunkIndex}${score}]\n${chunk.text}`;
    })
    .join("\n\n") || "이 질문에 대해 검색된 관련 PDF 문맥이 없습니다.";

  const result = await genai.models.generateContent({
    model: chatModel,
    contents: `당신은 ${courses[courseId].label} 과목을 돕는 조교입니다.학생의 질문은 한국어로 들어옵니다. 답변도 자연스러운 한국어로 작성하세요. 
    제공된 PDF 문맥을 우선적으로 근거로 삼아 답변하세요. 관련 PDF 문맥이 없어도 도움이 되도록 답변하되, "PDF 문맥에서 해당 내용을 찾지 못했습니다"라고 명확히 밝히세요. 또한, PDF 문맥은 있지만 답변이 그 문맥으로 뒷받침되지 않으면 PDF에서 찾지 못했다고 말하세요.
    
근거가 있는 내용은 **[Source 1]**처럼 본문 안에 출처를 표시하세요.
모든 답변은 Markdown 형식으로 작성하세요.
가독성을 위해 제목, 굵게, 목록, 짧은 문단을 적절히 사용하세요.
    
    PDF 문맥:
    ${context}

    질문:
    ${question}`,
    config: {
      temperature: 0.2
    }
  });

  return result.text?.trim() || "검색된 문맥에서 답변을 생성하지 못했습니다.";
}
