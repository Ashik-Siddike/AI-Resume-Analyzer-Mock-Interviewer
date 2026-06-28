import { NextRequest, NextResponse } from 'next/server';
import { runWithRotation } from '@/utils/geminiRotator';

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

export async function POST(req: NextRequest) {
  try {
    const { candidateName, targetRole, questions, chatHistory } = await req.json();

    if (!chatHistory || !Array.isArray(chatHistory) || chatHistory.length === 0) {
      return NextResponse.json({ error: 'Interview conversation log is empty' }, { status: 400 });
    }

    const formattedHistory = chatHistory.map((msg: Message) => 
      `${msg.role === 'user' ? 'Candidate' : 'Interviewer'}: ${msg.text}`
    ).join('\n');

    const prompt = `
      You are an expert Senior Technical Evaluator. 
      Analyze the completed technical interview transcript for candidate ${candidateName} who interviewed for the role of ${targetRole}.
      
      Here is the complete transcript of the interview:
      ${formattedHistory}
      
      Your task is to provide a comprehensive, objective, and constructive performance evaluation. 
      Generate scores out of 100 for Overall, Technical, and Communication capabilities, and identify specific strengths, weaknesses, and concrete recommendations.
      
      Return your response strictly in the following JSON format:
      {
        "overallScore": 85,
        "communicationScore": 90,
        "technicalScore": 80,
        "strengths": [
          "Identified strength 1 (e.g., strong understanding of React lifecycle hooks)",
          "Identified strength 2",
          "Identified strength 3"
        ],
        "weaknesses": [
          "Area of concern 1 (e.g., struggled to explain Node.js event loop mechanisms)",
          "Area of concern 2",
          "Area of concern 3"
        ],
        "recommendations": [
          "Actionable recommendation 1 (e.g., Read documentation on React 19 Compiler)",
          "Actionable recommendation 2",
          "Actionable recommendation 3"
        ],
        "generalFeedback": "A concise paragraph summarizing their performance, attitude, and fit for the role."
      }
      Do not include any markdown wrappers (like \`\`\`json) outside the JSON structure. Returns ONLY valid JSON.
    `;

    // Call Gemini with key rotation
    const resultJson = await runWithRotation(async (client) => {
      const model = client.getGenerativeModel({ model: 'gemini-2.5-flash' });
      const response = await model.generateContent({
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
        },
      });
      return response.response.text();
    });

    const parsedEvaluation = JSON.parse(resultJson);
    return NextResponse.json(parsedEvaluation);
  } catch (error: any) {
    console.error('Error during interview evaluation:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to generate interview evaluation' },
      { status: 500 }
    );
  }
}
