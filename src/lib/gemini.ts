import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export interface AISimplifiedBula {
  simplifiedLeaflet: string;
  summary: string;
  faq: { question: string; answer: string }[];
  criticalAlerts: string[];
  professionalData: {
    indications: string;
    contraindicationsFull: string;
    dosageAdjustments: string;
    interactionsDetailed: string;
    pharmacology: string;
    storageAndComposition: string;
  };
}

export interface FullMedicationData extends AISimplifiedBula {
  name: string;
  activeIngredient: string;
  manufacturer: string;
  category: string;
  originalLeaflet: string;
}

export async function simplifyBula(originalLeaflet: string, medicationName: string): Promise<AISimplifiedBula> {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Você é um especialista em farmacologia e comunicação em saúde. 
    Sua tarefa é processar a bula do medicamento "${medicationName}" em duas camadas: uma para o paciente (leigo) e outra para o farmacêutico (profissional).
    
    Bula Original:
    ${originalLeaflet}
    
    Regras para Camada Paciente:
    1. Use linguagem simples, evite termos técnicos complexos.
    2. O resumo (summary) deve ser um TL;DR de no máximo 3 frases.
    3. O FAQ deve conter perguntas essenciais.
    
    Regras para Camada Profissional (Pharmacist Mode):
    1. Extraia indicações terapêuticas precisas.
    2. Contraindicações completas (incluindo grupos de risco).
    3. Ajustes de dose (idosos, pediatria, insuficiência renal/hepática).
    4. Interações medicamentosas detalhadas e críticas.
    5. Farmacologia (mecanismo de ação, metabolismo, meia-vida).
    6. Armazenamento e Composição (excipientes importantes).
    
    Retorne APENAS o JSON.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          simplifiedLeaflet: { type: Type.STRING },
          summary: { type: Type.STRING },
          faq: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                answer: { type: Type.STRING }
              },
              required: ["question", "answer"]
            }
          },
          criticalAlerts: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          },
          professionalData: {
            type: Type.OBJECT,
            properties: {
              indications: { type: Type.STRING },
              contraindicationsFull: { type: Type.STRING },
              dosageAdjustments: { type: Type.STRING },
              interactionsDetailed: { type: Type.STRING },
              pharmacology: { type: Type.STRING },
              storageAndComposition: { type: Type.STRING }
            },
            required: ["indications", "contraindicationsFull", "dosageAdjustments", "interactionsDetailed", "pharmacology", "storageAndComposition"]
          }
        },
        required: ["simplifiedLeaflet", "summary", "faq", "criticalAlerts", "professionalData"]
      }
    }
  });

  try {
    return JSON.parse(response.text || "{}");
  } catch (e) {
    console.error("Error parsing AI response", e);
    throw new Error("Falha ao processar a bula com IA");
  }
}

export async function searchMedicationOnline(query: string): Promise<FullMedicationData> {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Pesquise na internet as informações oficiais da bula do medicamento: "${query}".
    Extraia o conteúdo completo da bula e estruture os dados em duas camadas: Paciente e Profissional (Farmacêutico).
    
    Você deve retornar:
    1. Nome comercial, Princípio ativo, Fabricante, Categoria.
    2. Texto da bula original.
    3. Versão simplificada, Resumo (TL;DR), FAQ, Alertas críticos.
    4. Dados Profissionais: Indicações precisas, Contraindicações completas, Ajustes de dose (idosos, renal, etc), Interações detalhadas, Farmacologia técnica, Armazenamento/Composição.
    
    Retorne APENAS o JSON seguindo o esquema definido.`,
    config: {
      tools: [{ googleSearch: {} }],
      toolConfig: { includeServerSideToolInvocations: true },
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          activeIngredient: { type: Type.STRING },
          manufacturer: { type: Type.STRING },
          category: { type: Type.STRING },
          originalLeaflet: { type: Type.STRING },
          simplifiedLeaflet: { type: Type.STRING },
          summary: { type: Type.STRING },
          faq: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                answer: { type: Type.STRING }
              },
              required: ["question", "answer"]
            }
          },
          criticalAlerts: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          },
          professionalData: {
            type: Type.OBJECT,
            properties: {
              indications: { type: Type.STRING },
              contraindicationsFull: { type: Type.STRING },
              dosageAdjustments: { type: Type.STRING },
              interactionsDetailed: { type: Type.STRING },
              pharmacology: { type: Type.STRING },
              storageAndComposition: { type: Type.STRING }
            },
            required: ["indications", "contraindicationsFull", "dosageAdjustments", "interactionsDetailed", "pharmacology", "storageAndComposition"]
          }
        },
        required: ["name", "activeIngredient", "manufacturer", "category", "originalLeaflet", "simplifiedLeaflet", "summary", "faq", "criticalAlerts", "professionalData"]
      }
    }
  });

  try {
    return JSON.parse(response.text || "{}");
  } catch (e) {
    console.error("Error parsing AI search response", e);
    throw new Error("Não foi possível encontrar informações confiáveis para este medicamento.");
  }
}
