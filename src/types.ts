export interface ProfessionalData {
  indications: string;
  contraindicationsFull: string;
  dosageAdjustments: string;
  interactionsDetailed: string;
  pharmacology: string;
  storageAndComposition: string;
}

export interface Medication {
  id: string;
  name: string;
  activeIngredient: string;
  manufacturer: string;
  category: string;
  originalLeaflet: string;
  simplifiedLeaflet?: string;
  summary?: string;
  faq?: { question: string; answer: string }[];
  criticalAlerts?: string[];
  professionalData?: ProfessionalData;
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  role: 'user' | 'admin';
}

export interface Comment {
  id: string;
  userId: string;
  userName: string;
  userPhoto: string;
  medicationId: string;
  text: string;
  likes: number;
  createdAt: string;
}

export interface Favorite {
  id: string;
  userId: string;
  medicationId: string;
  medicationName: string;
  createdAt: string;
}
