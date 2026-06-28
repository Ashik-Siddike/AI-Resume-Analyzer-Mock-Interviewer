import { NextRequest, NextResponse } from 'next/server';
import { runWithRotation } from '@/utils/geminiRotator';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'No file uploaded' }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Prompt to extract information and generate 5 targeted questions
    const prompt = `
      You are an expert technical interviewer and HR recruiter. 
      Analyze the attached candidate's resume (PDF) and extract their profile details.
      Based on their skills, experience level, and target job, generate exactly 5 relevant, challenging, and tailored interview questions. 
      The questions should contain a mix of 3 technical coding/architecture questions and 2 behavioral/scenario questions.
      
      Return your response strictly in the following JSON format:
      {
        "candidateName": "Full Name of Candidate",
        "skills": ["Skill 1", "Skill 2", "Skill 3", "Skill 4", "Skill 5"],
        "experienceLevel": "Junior / Mid / Senior",
        "targetRole": "Candidate's Target/Estimated Role Title",
        "questions": [
          { "id": 1, "text": "Tailored Technical/Behavioral Question 1", "category": "Technical" },
          { "id": 2, "text": "Tailored Technical/Behavioral Question 2", "category": "Technical" },
          { "id": 3, "text": "Tailored Technical/Behavioral Question 3", "category": "Technical" },
          { "id": 4, "text": "Tailored Technical/Behavioral Question 4", "category": "Behavioral" },
          { "id": 5, "text": "Tailored Technical/Behavioral Question 5", "category": "Behavioral" }
        ]
      }
      Do not include any markdown wrappers (like \`\`\`json) outside the JSON structure. Returns ONLY valid JSON.
    `;

    // Inline part for Gemini PDF input
    const pdfPart = {
      inlineData: {
        data: buffer.toString('base64'),
        mimeType: 'application/pdf',
      },
    };

    // Use our API key rotator to send request
    const resultJson = await runWithRotation(async (client) => {
      const model = client.getGenerativeModel({ model: 'gemini-2.5-flash' });
      const response = await model.generateContent({
        contents: [
          {
            role: 'user',
            parts: [pdfPart, { text: prompt }],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
        },
      });
      return response.response.text();
    });

    const parsedData = JSON.parse(resultJson);
    return NextResponse.json(parsedData);
  } catch (error: any) {
    console.error('Error analyzing resume:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to analyze resume' },
      { status: 500 }
    );
  }
}
