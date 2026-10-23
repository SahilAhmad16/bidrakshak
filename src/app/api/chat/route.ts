import { NextRequest, NextResponse } from 'next/server';
import { getAssistantResponse, ChatMessage } from '@/lib/chat-engine';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { messages } = body as { messages: ChatMessage[] };

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json(
        { error: 'Invalid request: messages array is required.' },
        { status: 400 }
      );
    }

    const reply = await getAssistantResponse(messages);

    return NextResponse.json({
      reply,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
  } catch (error) {
    console.error('[API /api/chat] Error generating chat response:', error);
    return NextResponse.json(
      {
        error: 'Failed to generate response. Please try again or check your connectivity.',
      },
      { status: 500 }
    );
  }
}
