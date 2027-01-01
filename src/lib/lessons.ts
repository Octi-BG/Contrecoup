export interface LessonStep {
  text: string;
  fen?: string;
  /** Cases à mettre en valeur. */
  marks?: string[];
  ask?: { prompt: string; accept: string[]; good: string; retry: string };
}
export interface Lesson { id: string; title: string; summary: string; steps: LessonStep[] }

/** Chaque coup accepté est vérifié par Stockfish dans tests/lessons.test.ts. */
export const LESSONS: Lesson[] = [
  {
    id: 'routine', title: 'La routine des 3 questions', summary: "Le remède contre l'inattention",
    steps: [
      { text: "La plupart des parties entre débutants se perdent sur une pièce oubliée, pas sur un manque de stratégie. Avant chaque coup, pose-toi trois questions : que menace son dernier coup ? Puis-je prendre quelque chose ou donner échec ? Après mon coup, une de mes pièces peut-elle être prise ?" },
      {
        text: "Question 1 : que menace-t-il ? Ici la dame et le fou blancs visent tous les deux le pion f7, juste à côté de ton roi. S'il prend, c'est mat.",
        fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', marks: ['f7'],
        ask: { prompt: 'Tu as les Noirs. Empêche le mat.', accept: ['g7g6', 'd8e7', 'd8f6'], good: 'Bien vu, la menace est parée.', retry: 'Cherche un coup qui protège f7 avec ta dame, ou qui chasse la dame blanche.' },
      },
      {
        text: "Question 2 : puis-je prendre quelque chose ? L'adversaire vient de poser son fou en g4.",
        fen: 'rn1qkbnr/ppp2ppp/3p4/4p3/4P1b1/5N1P/PPPP1PP1/RNBQKB1R w KQkq - 1 4',
        ask: { prompt: 'Trouve ce qui est à prendre.', accept: ['h3g4'], good: "Un fou contre rien du tout. C'est comme ça que se gagnent la plupart des parties à ton niveau.", retry: 'Regarde quelle pièce noire est attaquée par un simple pion.' },
      },
      {
        text: "Question 3 : est-ce que je laisse quelque chose en prise ? Un pion noir attaque ton fou en c4. Si tu l'oublies, tu perds une pièce.",
        fen: 'r1bqkbnr/p1pp1ppp/2n5/1p2p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4', marks: ['b5', 'c4'],
        ask: { prompt: 'Sauve ton fou, et gagne quelque chose au passage.', accept: ['c4b5'], good: "Parfait : le pion n'était pas défendu.", retry: "Le pion b5 est-il protégé par une pièce noire ?" },
      },
      { text: "Au début, cette routine paraît lente. Joue en 10 minutes ou plus pour avoir le temps de la faire, et entraîne-toi avec le radar : en quelques semaines, elle devient automatique." },
    ],
  },
  {
    id: 'valeur', title: 'Combien vaut une pièce', summary: 'Savoir quand prendre et quand échanger',
    steps: [
      { text: "Pion : 1. Cavalier : 3. Fou : 3. Tour : 5. Dame : 9. Avant une prise, imagine ce que l'adversaire reprend et compare. Donner un cavalier (3) contre une tour (5), c'est gagner. Donner une dame (9) contre une tour (5), c'est perdre." },
      {
        text: 'Une pièce défendue coûte cher à prendre, une pièce sans défense est gratuite. Ici ta dame peut prendre le pion d5, mais il est protégé par c6.',
        fen: '4k3/1p6/2p5/3p4/n7/8/8/R2QK3 w - - 0 1', marks: ['d5', 'a4'],
        ask: { prompt: 'Fais la prise gratuite.', accept: ['a1a4', 'd1a4'], good: "Le cavalier n'avait aucun défenseur : trois points gagnés.", retry: "Regarde la case a4 : une pièce noire la défend-elle ?" },
      },
      { text: "Quand plusieurs pièces visent la même case, joue l'échange dans ta tête jusqu'au bout, et prends d'abord avec la pièce qui vaut le moins cher." },
    ],
  },
  {
    id: 'ouverture', title: "Bien démarrer", summary: 'Trois objectifs pour les dix premiers coups',
    steps: [
      { text: "Pas besoin d'apprendre des ouvertures par cœur. Vise trois choses : un pion au centre, tes cavaliers et tes fous sortis, ton roi à l'abri. Évite de sortir la dame trop tôt et de bouger deux fois la même pièce sans raison." },
      {
        text: "Les deux camps ont avancé leur pion central. Il est temps de sortir une pièce, si possible avec une menace.",
        fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', marks: ['e5'],
        ask: { prompt: 'Sors un cavalier en attaquant le pion e5.', accept: ['g1f3'], good: "Le cavalier sort et l'adversaire doit déjà défendre son pion.", retry: 'Quel cavalier peut viser e5 en un seul coup ?' },
      },
      {
        text: "Le chemin est libre entre ton roi et ta tour. Le roque met le roi à l'abri et fait entrer la tour en jeu, le tout en un seul coup.",
        fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
        ask: { prompt: 'Roque : déplace ton roi de deux cases vers la tour.', accept: ['e1g1'], good: 'Ton roi est en sécurité. Fais-le avant le dixième coup dans presque toutes tes parties.', retry: 'Touche ton roi en e1, puis la case g1.' },
      },
    ],
  },
  {
    id: 'milieu', title: 'Trouver un plan au milieu', summary: "Que faire quand il n'y a rien à prendre",
    steps: [
      { text: "Le milieu de partie commence quand tes pièces sont sorties. Fais d'abord la routine des 3 questions. S'il n'y a rien d'urgent, améliore ta position : c'est déjà un vrai plan." },
      {
        text: 'Première idée : cherche ta pièce la moins utile et donne-lui un travail. Ici, un de tes fous dort encore sur sa case de départ.',
        fen: 'r2q1rk1/ppp2ppp/2npbn2/4p3/4P3/2NP1N2/PPP1BPPP/R1BQ1RK1 w - - 0 8', marks: ['c1'],
        ask: { prompt: 'Réveille le fou de c1.', accept: ['c1g5', 'c1e3', 'c1d2'], good: 'Toutes tes pièces légères participent maintenant.', retry: "Déplace le fou de c1 vers une case où il n'est pas pris." },
      },
      {
        text: "Deuxième idée : place tes tours sur les colonnes sans pion. Ici, les colonnes d et e sont ouvertes.",
        fen: 'r4rk1/ppp2ppp/2n5/8/8/2N5/PPP2PPP/R4RK1 w - - 0 1', marks: ['d1', 'e1'],
        ask: { prompt: 'Mets une tour sur une colonne ouverte.', accept: ['a1d1', 'f1d1', 'f1e1', 'a1e1'], good: "La tour contrôle maintenant toute la colonne et peut entrer dans le camp adverse.", retry: 'Vise d1 ou e1 avec une tour.' },
      },
      { text: "Troisième idée : trouve une cible. Un pion sans défenseur, un roi sans pions devant lui, une pièce coincée. Amène une deuxième pièce sur cette cible avant d'attaquer : seul, on n'attaque pas bien." },
      { text: "Le piège du milieu, c'est de suivre son attaque en oubliant celle de l'adversaire. Après chacun de ses coups, reviens à la question 1 : que menace-t-il ?" },
    ],
  },
  {
    id: 'tactiques', title: 'Trois pièges qui gagnent', summary: 'Fourchette, clouage, enfilade',
    steps: [
      {
        text: "La fourchette : une pièce en attaque deux à la fois. L'adversaire ne peut en sauver qu'une.",
        fen: 'r3k3/ppp2ppp/8/3N4/8/8/PPP2PPP/4K3 w q - 0 1',
        ask: { prompt: 'Attaque le roi et la tour avec ton cavalier.', accept: ['d5c7'], good: 'Le roi doit bouger, et la tour tombe.', retry: 'Depuis quelle case le cavalier vise-t-il à la fois e8 et a8 ?' },
      },
      {
        text: "Le clouage : une pièce ne peut plus bouger, sinon elle laisse son roi en échec.",
        fen: '4k3/ppp2ppp/2n5/8/8/8/PPP2PPP/4KB2 w - - 0 1', marks: ['c6', 'e8'],
        ask: { prompt: 'Cloue le cavalier avec ton fou.', accept: ['f1b5'], good: 'Le cavalier est bloqué. Une pièce clouée défend mal : attaque-la encore.', retry: 'Place le fou sur la diagonale qui passe par c6 et e8.' },
      },
      {
        text: "L'enfilade : tu attaques une grosse pièce, elle s'écarte, et tu prends celle qui est derrière.",
        fen: '8/8/8/3k3q/8/8/8/R3K3 w - - 0 1',
        ask: { prompt: 'Donne échec pour gagner la dame.', accept: ['a1a5'], good: "Le roi doit s'écarter, et la dame est à toi.", retry: 'Le roi et la dame sont sur la même rangée.' },
      },
    ],
  },
  {
    id: 'gagner', title: 'Gagner une partie gagnée', summary: "Ne plus laisser filer l'avantage",
    steps: [
      { text: "Être devant ne suffit pas : c'est là qu'on se relâche. Quand tu as plus de matériel, simplifie. Moins il reste de pièces, moins l'adversaire a de chances de te piéger." },
      {
        text: "Tu as une tour de plus. Les dames se font face.",
        fen: '6k1/6pp/5p2/4q3/8/4Q3/5PPP/3R2K1 w - - 0 1',
        ask: { prompt: 'Échange les dames.', accept: ['e3e5'], good: "Il reprend, mais il ne lui reste que des pions contre ta tour. La partie est simple.", retry: 'Prends sa dame avec la tienne.' },
      },
      {
        text: "Deuxième danger : le pat. Si l'adversaire n'est pas en échec mais n'a plus aucun coup, la partie est nulle. Ici, Df7 ferait pat.",
        fen: '7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', marks: ['f7'],
        ask: { prompt: 'Fais mat, pas pat.', accept: ['f1f8'], good: "Échec et mat. Quand l'adversaire n'a presque plus rien, joue des échecs ou vérifie qu'il lui reste un coup.", retry: 'Cherche un échec sur la dernière rangée.' },
      },
      { text: "En résumé, quand tu gagnes : échange les pièces, garde tes pions, continue la routine des 3 questions à chaque coup, et ne joue pas plus vite." },
    ],
  },
  {
    id: 'mats', title: 'Les mats à connaître', summary: 'Ceux qui reviennent tout le temps',
    steps: [
      {
        text: 'Le mat du couloir : le roi est enfermé derrière ses propres pions.',
        fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', marks: ['f7', 'g7', 'h7'],
        ask: { prompt: 'Fais mat en un coup.', accept: ['d1d8'], good: 'Aucune case de fuite : échec et mat.', retry: 'Amène ta tour sur la dernière rangée.' },
      },
      {
        text: "La même chose peut t'arriver. Ici, l'adversaire menace Td1 mat.",
        fen: '3r2k1/5ppp/8/8/1R6/8/5PPP/6K1 w - - 0 1', marks: ['d1'],
        ask: { prompt: 'Donne une case de sortie à ton roi avec un pion.', accept: ['h2h3', 'g2g3', 'h2h4', 'g2g4', 'f2f3', 'f2f4'], good: "Ton roi respire. Un petit coup comme h3 évite beaucoup de défaites.", retry: "Avance un des trois pions devant ton roi." },
      },
      {
        text: "Le mat du berger : la dame prend en f7, protégée par le fou. Sache le faire, et surtout le voir venir.",
        fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
        ask: { prompt: 'Termine la partie.', accept: ['h5f7'], good: "Le roi ne peut pas prendre la dame, car le fou la protège.", retry: 'Quel pion noir est attaqué par ta dame et ton fou ?' },
      },
    ],
  },
  {
    id: 'regles', title: 'Les règles qui surprennent', summary: 'Roque, prise en passant, promotion, nulles',
    steps: [
      { text: "Pour roquer, ni le roi ni la tour ne doivent avoir bougé, et les cases entre eux doivent être vides. Le roi ne doit pas être en échec, ni traverser une case attaquée, ni y arriver." },
      {
        text: "La prise en passant : si un pion adverse avance de deux cases et se pose à côté du tien, tu peux le prendre comme s'il n'avait avancé que d'une. C'est possible seulement au coup suivant. Le pion noir vient de jouer d7-d5.",
        fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2', marks: ['d5', 'd6'],
        ask: { prompt: 'Prends en passant.', accept: ['e5d6'], good: "Ton pion arrive en d6 et le pion noir disparaît.", retry: 'Déplace ton pion en diagonale, derrière le pion noir.' },
      },
      {
        text: "La promotion : un pion arrivé au bout devient la pièce de ton choix, presque toujours une dame.",
        fen: '8/P6k/8/8/8/8/8/4K3 w - - 0 1',
        ask: { prompt: 'Transforme ton pion.', accept: ['a7a8q'], good: 'Une dame de plus. En finale, faire avancer un pion est souvent tout le plan.', retry: 'Avance le pion a.' },
      },
      { text: "La partie est nulle en cas de pat, si la même position revient trois fois, si personne n'a assez de pièces pour mater, ou après 50 coups sans prise ni coup de pion." },
    ],
  },
];
