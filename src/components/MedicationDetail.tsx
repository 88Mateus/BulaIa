import React, { useState, useEffect } from 'react';
import { Medication, Comment, Favorite } from '../types';
import { db, auth } from '../lib/firebase';
import { collection, query, where, onSnapshot, addDoc, serverTimestamp, doc, updateDoc, deleteDoc, getDocs } from 'firebase/firestore';
import { simplifyBula } from '../lib/gemini';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from './ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { Badge } from './ui/badge';
import { ScrollArea } from './ui/scroll-area';
import { Separator } from './ui/separator';
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';
import { Input } from './ui/input';
import { AlertTriangle, Info, MessageSquare, Star, BookOpen, HelpCircle, Sparkles, ChevronLeft, Activity, FlaskConical, Beaker, Stethoscope } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import { toast } from 'sonner';

interface MedicationDetailProps {
  medication: Medication;
  onBack: () => void;
  isAdmin: boolean;
}

export default function MedicationDetail({ medication: initialMedication, onBack, isAdmin }: MedicationDetailProps) {
  const [medication, setMedication] = useState<Medication>(initialMedication);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [isFavorite, setIsFavorite] = useState(false);
  const [isSimplifying, setIsSimplifying] = useState(false);
  const [favoriteId, setFavoriteId] = useState<string | null>(null);

  useEffect(() => {
    // Listen for medication updates
    const unsubMed = onSnapshot(doc(db, 'medications', medication.id), (doc) => {
      if (doc.exists()) {
        setMedication({ id: doc.id, ...doc.data() } as Medication);
      }
    });

    // Listen for comments
    const q = query(collection(db, 'comments'), where('medicationId', '==', medication.id));
    const unsubComments = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Comment));
      setComments(docs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
    });

    // Check if favorite
    if (auth.currentUser) {
      const favQ = query(collection(db, 'favorites'), 
        where('userId', '==', auth.currentUser.uid),
        where('medicationId', '==', medication.id)
      );
      const unsubFav = onSnapshot(favQ, (snapshot) => {
        if (!snapshot.empty) {
          setIsFavorite(true);
          setFavoriteId(snapshot.docs[0].id);
        } else {
          setIsFavorite(false);
          setFavoriteId(null);
        }
      });
      return () => { unsubMed(); unsubComments(); unsubFav(); };
    }

    return () => { unsubMed(); unsubComments(); };
  }, [medication.id]);

  const handleSimplify = async () => {
    if (!isAdmin) return;
    setIsSimplifying(true);
    try {
      const result = await simplifyBula(medication.originalLeaflet, medication.name);
      await updateDoc(doc(db, 'medications', medication.id), {
        ...result,
        updatedAt: serverTimestamp()
      });
      toast.success("Análise clínica e simplificação concluídas!");
    } catch (error) {
      console.error(error);
      toast.error("Erro ao simplificar bula.");
    } finally {
      setIsSimplifying(false);
    }
  };

  const toggleFavorite = async () => {
    if (!auth.currentUser) {
      toast.error("Faça login para favoritar.");
      return;
    }

    try {
      if (isFavorite && favoriteId) {
        await deleteDoc(doc(db, 'favorites', favoriteId));
        toast.success("Removido dos favoritos");
      } else {
        await addDoc(collection(db, 'favorites'), {
          userId: auth.currentUser.uid,
          medicationId: medication.id,
          medicationName: medication.name,
          createdAt: new Date().toISOString()
        });
        toast.success("Adicionado aos favoritos");
      }
    } catch (error) {
      toast.error("Erro ao atualizar favoritos.");
    }
  };

  const postComment = async () => {
    if (!auth.currentUser) {
      toast.error("Faça login para comentar.");
      return;
    }
    if (!newComment.trim()) return;

    try {
      await addDoc(collection(db, 'comments'), {
        userId: auth.currentUser.uid,
        userName: auth.currentUser.displayName || 'Usuário',
        userPhoto: auth.currentUser.photoURL || '',
        medicationId: medication.id,
        text: newComment,
        likes: 0,
        createdAt: new Date().toISOString()
      });
      setNewComment('');
      toast.success("Comentário enviado!");
    } catch (error) {
      toast.error("Erro ao enviar comentário.");
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={onBack} className="gap-2">
          <ChevronLeft className="w-4 h-4" /> Voltar
        </Button>
        <div className="flex items-center gap-4">
          <Button 
            variant={isFavorite ? "default" : "outline"} 
            size="sm" 
            onClick={toggleFavorite}
            className="gap-2"
          >
            <Star className={`w-4 h-4 ${isFavorite ? "fill-current" : ""}`} />
            {isFavorite ? "Favoritado" : "Favoritar"}
          </Button>
        </div>
      </div>

      <header className="space-y-2">
        <div className="flex items-center gap-3">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">{medication.name}</h1>
          <Badge variant="secondary">{medication.category}</Badge>
        </div>
        <p className="text-slate-500">
          <span className="font-medium text-slate-700">Princípio Ativo:</span> {medication.activeIngredient} | 
          <span className="font-medium text-slate-700 ml-2">Fabricante:</span> {medication.manufacturer}
        </p>
      </header>

      {medication.criticalAlerts && medication.criticalAlerts.length > 0 && (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="p-4 flex gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-amber-900">Alertas Críticos</p>
              <ul className="text-sm text-amber-800 list-disc list-inside">
                {medication.criticalAlerts.map((alert, i) => (
                  <li key={i}>{alert}</li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="simplified" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="simplified" className="gap-2">
            <Sparkles className="w-4 h-4" /> Simplificada
          </TabsTrigger>
          <TabsTrigger value="clinical" className="gap-2">
            <Stethoscope className="w-4 h-4" /> Análise Clínica
          </TabsTrigger>
          <TabsTrigger value="faq" className="gap-2">
            <HelpCircle className="w-4 h-4" /> FAQ
          </TabsTrigger>
          <TabsTrigger value="original" className="gap-2">
            <BookOpen className="w-4 h-4" /> Bula Original
          </TabsTrigger>
        </TabsList>

        <TabsContent value="simplified" className="mt-4 space-y-4">
          {!medication.simplifiedLeaflet ? (
            <Card>
              <CardContent className="p-8 text-center space-y-4">
                <Info className="w-12 h-12 text-slate-300 mx-auto" />
                <div className="space-y-2">
                  <h3 className="font-semibold">Versão simplificada indisponível</h3>
                  <p className="text-sm text-slate-500">Esta bula ainda não foi processada pela nossa IA.</p>
                </div>
                {isAdmin && (
                  <Button onClick={handleSimplify} disabled={isSimplifying}>
                    {isSimplifying ? "Processando..." : "Gerar com IA"}
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-6">
              <Card className="bg-blue-50 border-blue-100">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-blue-900 flex items-center gap-2">
                    <Info className="w-4 h-4" /> Resumo Inteligente (TL;DR)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-blue-800 leading-relaxed">{medication.summary}</p>
                </CardContent>
              </Card>
              
              <div className="prose prose-slate max-w-none">
                <ReactMarkdown>{medication.simplifiedLeaflet}</ReactMarkdown>
              </div>

              <div className="p-4 bg-slate-100 rounded-lg text-xs text-slate-500 border border-slate-200">
                <strong>Aviso Legal:</strong> Esta versão simplificada foi gerada por inteligência artificial e serve apenas para fins informativos. Nunca substitua a orientação de um médico ou farmacêutico. Em caso de dúvida, consulte a bula original ou um profissional de saúde.
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="clinical" className="mt-4 space-y-4">
          {!medication.professionalData ? (
            <Card className="border-amber-200 bg-amber-50">
              <CardContent className="p-8 text-center space-y-4">
                <AlertTriangle className="w-12 h-12 text-amber-600 mx-auto" />
                <div className="space-y-2">
                  <h3 className="font-semibold text-amber-900">Análise Clínica indisponível</h3>
                  <p className="text-sm text-amber-800">Este medicamento ainda não possui análise técnica para profissionais.</p>
                </div>
                {isAdmin && (
                  <Button 
                    variant="outline" 
                    className="border-amber-300 hover:bg-amber-100"
                    onClick={handleSimplify} 
                    disabled={isSimplifying}
                  >
                    {isSimplifying ? "Gerando Análise..." : "Gerar Análise Clínica com IA"}
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card className="border-blue-200">
                <CardHeader className="pb-2 flex flex-row items-center gap-2">
                  <Activity className="w-4 h-4 text-blue-600" />
                  <CardTitle className="text-sm font-bold">Indicações Terapêuticas</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-slate-700">
                  {medication.professionalData.indications}
                </CardContent>
              </Card>

              <Card className="border-red-200">
                <CardHeader className="pb-2 flex flex-row items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-600" />
                  <CardTitle className="text-sm font-bold text-red-900">Contraindicações Completas</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-slate-700">
                  {medication.professionalData.contraindicationsFull}
                </CardContent>
              </Card>

              <Card className="border-amber-200">
                <CardHeader className="pb-2 flex flex-row items-center gap-2">
                  <Stethoscope className="w-4 h-4 text-amber-600" />
                  <CardTitle className="text-sm font-bold">Ajustes de Dose</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-slate-700">
                  {medication.professionalData.dosageAdjustments}
                </CardContent>
              </Card>

              <Card className="border-purple-200">
                <CardHeader className="pb-2 flex flex-row items-center gap-2">
                  <FlaskConical className="w-4 h-4 text-purple-600" />
                  <CardTitle className="text-sm font-bold">Interações Críticas</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-slate-700">
                  {medication.professionalData.interactionsDetailed}
                </CardContent>
              </Card>

              <Card className="border-emerald-200">
                <CardHeader className="pb-2 flex flex-row items-center gap-2">
                  <Beaker className="w-4 h-4 text-emerald-600" />
                  <CardTitle className="text-sm font-bold">Farmacologia & Cinética</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-slate-700">
                  {medication.professionalData.pharmacology}
                </CardContent>
              </Card>

              <Card className="border-slate-200">
                <CardHeader className="pb-2 flex flex-row items-center gap-2">
                  <Info className="w-4 h-4 text-slate-600" />
                  <CardTitle className="text-sm font-bold">Composição & Armazenamento</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-slate-700">
                  {medication.professionalData.storageAndComposition}
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>

        <TabsContent value="faq" className="mt-4 space-y-4">
          {medication.faq ? (
            <div className="space-y-4">
              {medication.faq.map((item, i) => (
                <Card key={i}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base font-bold">{item.question}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-slate-600">{item.answer}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <p className="text-center py-12 text-slate-500">FAQ ainda não disponível para este medicamento.</p>
          )}
        </TabsContent>

        <TabsContent value="original" className="mt-4">
          <Card>
            <CardContent className="p-0">
              <ScrollArea className="h-[500px] p-6">
                <div className="whitespace-pre-wrap text-sm text-slate-700 font-mono leading-relaxed">
                  {medication.originalLeaflet}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Separator />

      <section className="space-y-4">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <MessageSquare className="w-5 h-5" /> Comentários e Experiências
        </h2>
        
        <div className="flex gap-3">
          <Avatar className="w-10 h-10">
            <AvatarImage src={auth.currentUser?.photoURL || ''} />
            <AvatarFallback>{auth.currentUser?.displayName?.[0] || 'U'}</AvatarFallback>
          </Avatar>
          <div className="flex-1 space-y-2">
            <Input 
              placeholder="Compartilhe sua experiência ou dúvida..." 
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && postComment()}
            />
            <div className="flex justify-end">
              <Button size="sm" onClick={postComment}>Enviar</Button>
            </div>
          </div>
        </div>

        <div className="space-y-4 mt-6">
          <AnimatePresence>
            {comments.map((comment) => (
              <motion.div 
                key={comment.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="flex gap-3 p-4 rounded-lg border bg-white"
              >
                <Avatar className="w-8 h-8">
                  <AvatarImage src={comment.userPhoto} />
                  <AvatarFallback>{comment.userName[0]}</AvatarFallback>
                </Avatar>
                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">{comment.userName}</p>
                    <p className="text-xs text-slate-400">{new Date(comment.createdAt).toLocaleDateString()}</p>
                  </div>
                  <p className="text-sm text-slate-700">{comment.text}</p>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          {comments.length === 0 && (
            <p className="text-center py-8 text-slate-400 italic">Nenhum comentário ainda. Seja o primeiro!</p>
          )}
        </div>
      </section>
    </div>
  );
}
