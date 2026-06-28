import { NextRequest, NextResponse } from 'next/server';
import { runWithRotation } from '@/utils/geminiRotator';

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

interface Question {
  id: number;
  text: string;
  category: string;
}

export async function POST(req: NextRequest) {
  try {
    const { candidateName, targetRole, questions, chatHistory, currentQuestionIndex } = await req.json();

    if (!questions || !Array.isArray(questions)) {
      return NextResponse.json({ error: 'Questions list is missing' }, { status: 400 });
    }

    const formattedHistory = (chatHistory || []).map((msg: Message) => 
      `${msg.role === 'user' ? 'Candidate' : 'Interviewer'}: ${msg.text}`
    ).join('\n');

    const nextQuestion = questions[currentQuestionIndex];

    let prompt = '';
    
    if (currentQuestionIndex >= questions.length) {
      // All questions have been asked, evaluate and wrap up
      prompt = `
        You are a senior technical interviewer conducting an interview for ${candidateName} for the position of ${targetRole}.
        All 5 interview questions have been asked and answered.
        Here is the full conversation history:
        ${formattedHistory}
        
        Write a friendly closing message thanking the candidate for their time. Let them know that their interview is now complete, and that their evaluation is being prepared. 
        You MUST append the exact string "[INTERVIEW_COMPLETE]" (without quotes) at the very end of your response so the app knows to redirect to the evaluation page.
      `;
    } else {
      // Ask the next question
      prompt = `
        You are a highly professional, empathetic, and encouraging technical interviewer conducting an interview for ${candidateName} for the position of ${targetRole}.
        
        Here is the list of questions you are planned to ask:
        ${questions.map((q: Question) => `Q${q.id} [${q.category}]: ${q.text}`).join('\n')}
        
        Here is the chat history so far:
        ${formattedHistory || '(No history yet. Welcome the candidate and start the interview.)'}
        
        Your Task:
        1. Review the candidate's last response (if any). Acknowledge it briefly and professionally.
        2. Ask the NEXT question in our list:
           - The next question to ask is: Question ${nextQuestion.id} (${nextQuestion.category}): "${nextQuestion.text}"
        3. Do not ask multiple questions. Only ask this one specific question.
        4. Keep your tone professional, constructive, and friendly. Do not output anything other than your interview dialogue.
      `;
    }

    // Call Gemini with key rotation
    const responseText = await runWithRotation(async (client) => {
      const model = client.getGenerativeModel({ model: 'gemini-2.5-flash' });
      const response = await model.generateContent(prompt);
      return response.response.text();
    });

    return NextResponse.json({ response: responseText });
  } catch (error: any) {
    console.error('Error in mock interview endpoint:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to process interview response' },
      { status: 500 }
    );
  }
}
