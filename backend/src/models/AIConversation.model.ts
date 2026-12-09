import mongoose, { Schema, Document } from 'mongoose'

export interface IAIConversationMessage {
  role: 'user' | 'assistant'
  content: string
  intent?: string
  verifiedData?: any
  charts?: any[]
  tables?: any[]
  provenance?: {
    source: string
    provider: string
    scope: string
    timestamp: string
  }
  createdAt: Date
}

export interface IAIConversation extends Document {
  userId: mongoose.Types.ObjectId | string
  role: string
  title: string
  messages: IAIConversationMessage[]
  createdAt: Date
  updatedAt: Date
}

const AIConversationSchema = new Schema<IAIConversation>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, required: true },
    title: { type: String, default: 'UniS Intelligence Chat' },
    messages: [
      {
        role: { type: String, enum: ['user', 'assistant'], required: true },
        content: { type: String, required: true },
        intent: { type: String },
        verifiedData: { type: Schema.Types.Mixed },
        charts: [{ type: Schema.Types.Mixed }],
        tables: [{ type: Schema.Types.Mixed }],
        provenance: { type: Schema.Types.Mixed },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
)

AIConversationSchema.index({ userId: 1, updatedAt: -1 })

export const AIConversationModel =
  mongoose.models.AIConversation ||
  mongoose.model<IAIConversation>('AIConversation', AIConversationSchema)
