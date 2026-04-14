import React, { useState, useEffect } from 'react';
import { Medication, UserProfile, Favorite } from './types';
import { db, auth } from './lib/firebase';
import { collection, query, onSnapshot, addDoc, getDocs, where, doc, setDoc } from 'firebase/firestore';
import { signInWithPopup, GoogleAuthProvider, onAuthStateChanged, signOut } from 'firebase/auth';
import { searchMedicationOnline } from './lib/gemini';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from './components/ui/card';
import { Badge } from './components/ui/badge';
import { Toaster } from './components/ui/sonner';
import { toast } from 'sonner';
import { Search, Pill, User, LogOut, Star, Plus, ShieldCheck, Github, Sparkles } from 'lucide-react';
import MedicationDetail from './components/MedicationDetail';
import { motion, AnimatePresence } from 'motion/react';

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMedication, setSelectedMedication] = useState<Medication | null>(null);
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [view, setView] = useState<'search' | 'favorites'>('search');
  const [isLoading, setIsLoading] = useState(true);
  const [isSearchingAI, setIsSearchingAI] = useState(false);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const userDoc = doc(db, 'users', firebaseUser.uid);
        const userData: UserProfile = {
          uid: firebaseUser.uid,
          displayName: firebaseUser.displayName || 'Usuário',
          email: firebaseUser.email || '',
          photoURL: firebaseUser.photoURL || '',
          role: firebaseUser.email === '88mateus.fernandes@gmail.com' ? 'admin' : 'user'
        };
        await setDoc(userDoc, userData, { merge: true });
        setUser(userData);

        // Listen for favorites
        const favQ = query(collection(db, 'favorites'), where('userId', '==', firebaseUser.uid));
        onSnapshot(favQ, (snapshot) => {
          setFavorites(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Favorite)));
        });
      } else {
        setUser(null);
        setFavorites([]);
      }
      setIsLoading(false);
    });

    // Listen for medications
    const unsubMeds = onSnapshot(collection(db, 'medications'), (snapshot) => {
      setMedications(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Medication)));
    });

    return () => { unsubAuth(); unsubMeds(); };
  }, []);

  const handleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      const result = await signInWithPopup(auth, provider);
      console.log("Login success:", result.user);
      toast.success("Login realizado com sucesso!");
    } catch (error: any) {
      console.error("Login error details:", error);
      if (error.code === 'auth/unauthorized-domain') {
        toast.error("Erro: Domínio não autorizado no Firebase Console.");
      } else {
        toast.error(`Erro ao fazer login: ${error.message || 'Erro desconhecido'}`);
      }
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    toast.success("Logout realizado.");
  };

  const handleAISearch = async () => {
    if (!searchTerm.trim()) {
      toast.error("Digite o nome de um medicamento para buscar.");
      return;
    }

    setIsSearchingAI(true);
    const toastId = toast.loading(`Buscando "${searchTerm}" na internet com IA...`);
    
    try {
      const result = await searchMedicationOnline(searchTerm);
      
      // Verifica se já existe (evitar duplicatas por busca de IA)
      const q = query(collection(db, 'medications'), where('name', '==', result.name));
      const existing = await getDocs(q);
      
      let newMed;
      if (existing.empty) {
        const docRef = await addDoc(collection(db, 'medications'), {
          ...result,
          createdAt: new Date().toISOString()
        });
        newMed = { id: docRef.id, ...result } as Medication;
        toast.success(`"${result.name}" encontrado e adicionado ao banco!`, { id: toastId });
      } else {
        newMed = { id: existing.docs[0].id, ...existing.docs[0].data() } as Medication;
        toast.success(`"${result.name}" já estava no nosso banco.`, { id: toastId });
      }
      
      setSelectedMedication(newMed);
      setSearchTerm('');
    } catch (error: any) {
      console.error("AI Search error:", error);
      toast.error(error.message || "Erro na busca inteligente.", { id: toastId });
    } finally {
      setIsSearchingAI(false);
    }
  };

  const filteredMedications = medications.filter(med => 
    med.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    med.activeIngredient.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const favoriteMedications = medications.filter(med => 
    favorites.some(fav => fav.medicationId === med.id)
  );

  const seedDatabase = async () => {
    // Permite seed se for admin OU se o banco estiver vazio (para facilitar testes iniciais)
    if (user?.role !== 'admin' && medications.length > 0) {
      toast.error("Apenas administradores podem adicionar novos medicamentos.");
      return;
    }
    
    const exampleMeds = [
      {
        name: "Paracetamol",
        activeIngredient: "Paracetamol",
        manufacturer: "Medley",
        category: "Analgésico",
        originalLeaflet: "INDICAÇÕES: Tratamento de dores leves a moderadas e febre.\nCONTRAINDICAÇÕES: Doença grave no fígado ou alergia ao componente.\nPOSOLOGIA: 500mg a 1000mg a cada 6 horas.",
        createdAt: new Date().toISOString()
      },
      {
        name: "Dipirona Monoidratada",
        activeIngredient: "Dipirona",
        manufacturer: "EMS",
        category: "Analgésico",
        originalLeaflet: "INDICAÇÕES: Analgésico e antitérmico.\nCONTRAINDICAÇÕES: Alergia a pirazolonas, asma induzida por analgésicos, gravidez (último trimestre).\nPOSOLOGIA: 500mg a 1g até 4 vezes ao dia.",
        createdAt: new Date().toISOString()
      },
      {
        name: "Omeprazol",
        activeIngredient: "Omeprazol",
        manufacturer: "Eurofarma",
        category: "Antiulceroso",
        originalLeaflet: "INDICAÇÕES: Tratamento de úlceras gástricas e duodenais, refluxo gastroesofágico.\nCONTRAINDICAÇÕES: Hipersensibilidade ao omeprazol.\nPOSOLOGIA: Geralmente 20mg uma vez ao dia antes do café.",
        createdAt: new Date().toISOString()
      },
      {
        name: "Losartana Potássica",
        activeIngredient: "Losartana",
        manufacturer: "Neo Química",
        category: "Anti-hipertensivo",
        originalLeaflet: "INDICAÇÕES: Tratamento da hipertensão arterial e insuficiência cardíaca.\nCONTRAINDICAÇÕES: Gravidez, insuficiência hepática grave.\nPOSOLOGIA: 50mg uma vez ao dia.",
        createdAt: new Date().toISOString()
      },
      {
        name: "Simvastatina",
        activeIngredient: "Simvastatina",
        manufacturer: "Medley",
        category: "Hipolipemiante",
        originalLeaflet: "INDICAÇÕES: Redução de níveis elevados de colesterol total e LDL-colesterol.\nCONTRAINDICAÇÕES: Doença hepática ativa, gravidez e amamentação.\nPOSOLOGIA: 10mg a 40mg à noite.",
        createdAt: new Date().toISOString()
      }
    ];

    try {
      toast.info("Iniciando cadastro de medicamentos...");
      for (const med of exampleMeds) {
        // Verifica se já existe para não duplicar no seed
        const exists = medications.some(m => m.name === med.name);
        if (!exists) {
          await addDoc(collection(db, 'medications'), med);
        }
      }
      toast.success("Medicamentos populares cadastrados!");
    } catch (error: any) {
      console.error("Seed error:", error);
      toast.error("Erro ao popular banco: " + error.message);
    }
  };

  if (selectedMedication) {
    return (
      <div className="min-h-screen bg-slate-50">
        <MedicationDetail 
          medication={selectedMedication} 
          onBack={() => setSelectedMedication(null)} 
          isAdmin={user?.role === 'admin'}
        />
        <Toaster position="top-center" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <nav className="bg-white border-b sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => setView('search')}>
            <div className="bg-blue-600 p-2 rounded-lg">
              <Pill className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-bold tracking-tight text-slate-900">Bula<span className="text-blue-600">IA</span></span>
          </div>

          <div className="flex items-center gap-4">
            {user ? (
              <div className="flex items-center gap-3">
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className={`gap-2 ${view === 'favorites' ? 'text-blue-600 bg-blue-50' : ''}`}
                  onClick={() => setView('favorites')}
                >
                  <Star className="w-4 h-4" /> Favoritos
                </Button>
                <div className="flex items-center gap-2 pl-2 border-l">
                  <span className="text-sm font-medium hidden sm:inline">{user.displayName}</span>
                  <Button variant="ghost" size="icon" onClick={handleLogout}>
                    <LogOut className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ) : (
              <Button size="sm" onClick={handleLogin} className="gap-2">
                <User className="w-4 h-4" /> Entrar
              </Button>
            )}
          </div>
        </div>
      </nav>

      <main className="flex-1 max-w-5xl mx-auto w-full p-4 space-y-8">
        {view === 'search' ? (
          <>
            <section className="text-center space-y-4 py-8">
              <h2 className="text-4xl font-extrabold text-slate-900">Bulas Médicas <span className="text-blue-600">Simplificadas</span></h2>
              <p className="text-slate-500 max-w-2xl mx-auto">
                Entenda seus medicamentos com facilidade. Use nossa IA para traduzir bulas complexas em informações claras e seguras.
              </p>
              <div className="max-w-xl mx-auto flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-5 h-5" />
                  <Input 
                    className="pl-10 h-12 text-lg shadow-sm border-slate-200 focus:ring-blue-500" 
                    placeholder="Busque por nome ou princípio ativo..." 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        if (filteredMedications.length === 0) {
                          handleAISearch();
                        }
                      }
                    }}
                  />
                </div>
                <Button 
                  className="h-12 px-6 bg-blue-600 hover:bg-blue-700 shadow-sm"
                  onClick={() => {
                    if (filteredMedications.length === 0 && searchTerm.trim()) {
                      handleAISearch();
                    }
                  }}
                >
                  Buscar
                </Button>
              </div>
            </section>

            <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <AnimatePresence>
                {filteredMedications.map((med) => (
                  <motion.div
                    key={med.id}
                    layout
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                  >
                    <Card 
                      className="cursor-pointer hover:shadow-md transition-shadow border-slate-200"
                      onClick={() => setSelectedMedication(med)}
                    >
                      <CardHeader className="pb-2">
                        <div className="flex justify-between items-start">
                          <CardTitle className="text-lg">{med.name}</CardTitle>
                          <Badge variant="outline" className="text-[10px] uppercase tracking-wider">{med.category}</Badge>
                        </div>
                        <CardDescription>{med.activeIngredient}</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm text-slate-500 line-clamp-2">
                          {med.summary || "Clique para ver a bula e o resumo da IA."}
                        </p>
                        <div className="mt-4 flex items-center justify-between">
                          <span className="text-[10px] text-slate-400 font-medium uppercase">{med.manufacturer}</span>
                          <Button variant="ghost" size="sm" className="text-blue-600 hover:text-blue-700 p-0 h-auto">Ver Detalhes</Button>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                ))}
              </AnimatePresence>
              {filteredMedications.length === 0 && !isLoading && (
                <div className="col-span-full flex flex-col items-center justify-center py-12 px-4">
                  <motion.div 
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="max-w-md w-full text-center space-y-8"
                  >
                    <div className="space-y-4">
                      <div className="bg-slate-100 w-20 h-20 rounded-full flex items-center justify-center mx-auto">
                        <Pill className="w-10 h-10 text-slate-400" />
                      </div>
                      <div className="space-y-2">
                        <h3 className="text-xl font-bold text-slate-900">Medicamento não encontrado</h3>
                        <p className="text-slate-500">
                          Não temos "{searchTerm}" cadastrado em nosso banco de dados local.
                        </p>
                      </div>
                    </div>

                    <Card className="border-blue-200 bg-blue-50/50 shadow-sm overflow-hidden">
                      <div className="bg-blue-600 h-1 w-full" />
                      <CardContent className="p-6 space-y-4">
                        <div className="flex items-center gap-2 text-blue-700 font-bold justify-center">
                          <Sparkles className="w-5 h-5 animate-pulse" />
                          <span>Ativar Busca Inteligente</span>
                        </div>
                        <p className="text-sm text-blue-600 leading-relaxed">
                          Nossa IA pode varrer a internet agora mesmo para encontrar a bula oficial de <strong>{searchTerm}</strong> e organizar todas as informações para você.
                        </p>
                        <Button 
                          onClick={handleAISearch} 
                          disabled={isSearchingAI}
                          className="w-full bg-blue-600 hover:bg-blue-700 h-12 text-lg font-semibold shadow-md transition-all active:scale-95"
                        >
                          {isSearchingAI ? (
                            <div className="flex items-center gap-2">
                              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                              <span>Processando Bula...</span>
                            </div>
                          ) : (
                            `Buscar "${searchTerm}" com IA`
                          )}
                        </Button>
                        <p className="text-[10px] text-blue-400 uppercase tracking-widest font-bold">
                          Powered by Gemini AI & Google Search
                        </p>
                      </CardContent>
                    </Card>
                  </motion.div>
                </div>
              )}
            </section>
          </>
        ) : (
          <section className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-bold flex items-center gap-2">
                <Star className="w-6 h-6 text-amber-500 fill-current" /> Meus Favoritos
              </h2>
              <Button variant="ghost" onClick={() => setView('search')}>Voltar para busca</Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {favoriteMedications.map((med) => (
                <Card 
                  key={med.id}
                  className="cursor-pointer hover:shadow-md transition-shadow border-slate-200"
                  onClick={() => setSelectedMedication(med)}
                >
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">{med.name}</CardTitle>
                    <CardDescription>{med.activeIngredient}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-slate-500 line-clamp-2">{med.summary}</p>
                  </CardContent>
                </Card>
              ))}
              {favoriteMedications.length === 0 && (
                <div className="col-span-full text-center py-20">
                  <p className="text-slate-400 italic">Você ainda não favoritou nenhum medicamento.</p>
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      <footer className="bg-white border-t py-8 mt-12">
        <div className="max-w-5xl mx-auto px-4 flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-2">
            <Pill className="w-5 h-5 text-blue-600" />
            <span className="font-bold text-slate-700">BulaIA</span>
          </div>
          <p className="text-sm text-slate-500">© 2026 BulaIA. Informação acessível para todos.</p>
          <div className="flex items-center gap-4">
            <Button variant="outline" size="sm" onClick={seedDatabase} className="gap-2">
              <Plus className="w-4 h-4" /> Popular Banco
            </Button>
            {user?.role === 'admin' && (
              <div className="hidden md:flex items-center gap-2 text-xs text-green-600 bg-green-50 px-2 py-1 rounded border border-green-100">
                <ShieldCheck className="w-3 h-3" /> Admin
              </div>
            )}
          </div>
        </div>
      </footer>
      <Toaster position="top-center" />
    </div>
  );
}
