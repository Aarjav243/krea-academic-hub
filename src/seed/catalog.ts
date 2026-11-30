// Made-up names and course catalogue for the seed. Nothing here is real (prd.md section 13).

export const FIRST_NAMES = [
  "Aarav", "Aditi", "Aditya", "Ananya", "Anika", "Arjun", "Avni", "Ayaan", "Bhavya", "Chaitra",
  "Devika", "Dhruv", "Diya", "Eshaan", "Farhan", "Gauri", "Harsh", "Ishaan", "Isha", "Jiya",
  "Kabir", "Kiran", "Lakshmi", "Madhav", "Mahika", "Naveen", "Neha", "Nikhil", "Oviya", "Pranav",
  "Priya", "Rahul", "Riya", "Rohan", "Saanvi", "Samar", "Sanjana", "Shreya", "Siddharth", "Tanvi",
  "Uday", "Vaishnavi", "Varun", "Vedant", "Yash", "Zoya", "Aisha", "Imran", "Sana", "Zaid",
  "Gurleen", "Harpreet", "Jasleen", "Manpreet", "Tenzin", "Lalit", "Ritika", "Sneha", "Tarun", "Utkarsh",
  "Charvi", "Dev", "Ekta", "Faizan", "Gopal", "Hema", "Indu", "Jatin", "Komal", "Lavanya",
];

export const LAST_NAMES = [
  "Agarwal", "Bose", "Chandra", "Desai", "Fernandes", "Gupta", "Hegde", "Iyengar", "Joshi", "Kapoor",
  "Kulkarni", "Lal", "Malhotra", "Mehta", "Mishra", "Naidu", "Pillai", "Prasad", "Qureshi", "Reddy",
  "Sengupta", "Shetty", "Singh", "Sinha", "Tripathi", "Varma", "Yadav", "Banerjee", "Chatterjee", "D'Souza",
  "Dutta", "Ghosh", "Gill", "Hussain", "Jain", "Khan", "Krishnan", "Kumar", "Mukherjee", "Nambiar",
  "Oberoi", "Patel", "Rajan", "Sharma", "Thakur", "Venkatesh", "Wadhwa", "Bhatt", "Choudhury", "Dsilva",
  "Goswami", "Kamath", "Mahajan", "Nayak", "Pandey", "Rastogi", "Saxena", "Trivedi", "Uppal", "Vora",
];

export type DisciplineSpec = { code: string; name: string; weight: number; titles: string[] };

// weight = how many students pick it as a major (relative). Ten hand-written titles each;
// the seed adds "Special Topics" and "Capstone" to make twelve.
export const DISCIPLINES: DisciplineSpec[] = [
  { code: "DATA", name: "Data Science", weight: 9, titles: ["Introduction to Data Science", "Programming for Data Science", "Statistics for Data Science", "Applied Machine Learning", "Databases and SQL", "Data Management", "Data Visualisation", "Deep Learning", "Data Engineering", "Natural Language Processing"] },
  { code: "ECON", name: "Economics", weight: 9, titles: ["Principles of Microeconomics", "Principles of Macroeconomics", "Mathematics for Economists", "Intermediate Microeconomics", "Intermediate Macroeconomics", "Introduction to Econometrics", "Development Economics", "Game Theory", "Public Economics", "International Trade"] },
  { code: "COMP", name: "Computer Science", weight: 8, titles: ["Introduction to Programming", "Discrete Structures", "Computer Systems", "Data Structures", "Algorithms", "Database Systems", "Operating Systems", "Computer Networks", "Software Engineering", "Artificial Intelligence"] },
  { code: "MATH", name: "Mathematics", weight: 4, titles: ["Calculus I", "Linear Algebra", "Probability", "Calculus II", "Real Analysis", "Differential Equations", "Abstract Algebra", "Numerical Methods", "Topology", "Optimisation"] },
  { code: "PHYS", name: "Physics", weight: 3, titles: ["Mechanics", "Electricity and Magnetism", "Waves and Optics", "Thermal Physics", "Quantum Mechanics I", "Classical Mechanics", "Electrodynamics", "Statistical Mechanics", "Astrophysics", "Solid State Physics"] },
  { code: "CHEM", name: "Chemistry", weight: 3, titles: ["General Chemistry", "Organic Chemistry I", "Inorganic Chemistry", "Physical Chemistry", "Analytical Chemistry", "Organic Chemistry II", "Spectroscopy", "Biochemistry", "Materials Chemistry", "Green Chemistry"] },
  { code: "BIOL", name: "Biological Sciences", weight: 5, titles: ["Cell Biology", "Genetics", "Ecology", "Microbiology", "Molecular Biology", "Physiology", "Evolution", "Immunology", "Bioinformatics", "Neuroscience"] },
  { code: "ENVS", name: "Environmental Studies", weight: 4, titles: ["Introduction to Environmental Studies", "Climate Science", "Environmental Policy", "Conservation Biology", "Water Resources", "Environmental Economics", "Urban Ecology", "Energy Systems", "Remote Sensing", "Sustainability Practice"] },
  { code: "PSYC", name: "Psychology", weight: 7, titles: ["Introduction to Psychology", "Research Methods", "Developmental Psychology", "Cognitive Psychology", "Social Psychology", "Abnormal Psychology", "Psychological Statistics", "Personality Psychology", "Counselling Skills", "Behavioural Neuroscience"] },
  { code: "SOAN", name: "Sociology & Anthropology", weight: 4, titles: ["Introduction to Sociology", "Introduction to Anthropology", "Social Theory", "Research Methods in Social Science", "Gender and Society", "Urban Anthropology", "Sociology of Religion", "Kinship and Family", "Media and Culture", "Ethnographic Methods"] },
  { code: "POIR", name: "Politics & International Relations", weight: 5, titles: ["Introduction to Political Science", "International Relations", "Indian Politics", "Political Theory", "Comparative Politics", "Public Policy", "Security Studies", "Political Economy", "Foreign Policy of India", "Global Governance"] },
  { code: "HIST", name: "History", weight: 3, titles: ["Ancient India", "Medieval India", "Modern India", "World History", "Historiography", "Colonialism and Nationalism", "Economic History of India", "History of Science", "Cold War", "Oral History"] },
  { code: "PHIL", name: "Philosophy", weight: 2, titles: ["Introduction to Philosophy", "Logic", "Ethics", "Indian Philosophy", "Philosophy of Mind", "Political Philosophy", "Epistemology", "Philosophy of Science", "Existentialism", "Aesthetics"] },
  { code: "LITC", name: "Literature & Creative Writing", weight: 3, titles: ["Introduction to Literature", "Creative Writing Workshop", "Poetry", "The Novel", "Indian Writing in English", "Drama", "Literary Theory", "Translation Studies", "Postcolonial Literature", "Writing for Screen"] },
  { code: "BUSI", name: "Business Studies", weight: 8, titles: ["Principles of Management", "Financial Accounting", "Marketing", "Organisational Behaviour", "Corporate Finance", "Operations Management", "Entrepreneurship", "Business Analytics", "Strategy", "Consumer Behaviour"] },
  { code: "ARTS", name: "Arts & Performance", weight: 2, titles: ["Introduction to Visual Arts", "Drawing Studio", "Theatre Foundations", "Music Appreciation", "Digital Media", "Film Studies", "Design Thinking", "Performance Studio", "Sculpture", "Art History"] },
  { code: "EART", name: "Earth Sciences", weight: 2, titles: ["Physical Geology", "Mineralogy", "Geomorphology", "Hydrology", "Meteorology", "Structural Geology", "Palaeontology", "Geochemistry", "Geographic Information Systems", "Natural Hazards"] },
  { code: "GLOB", name: "Global Studies", weight: 3, titles: ["Introduction to Global Studies", "Globalisation", "Migration and Diaspora", "Human Rights", "Development Studies", "Regional Studies: South Asia", "Global Health", "Trade and Institutions", "Conflict and Peace", "Culture and Globalisation"] },
];

// Course numbers inside each discipline: three per level, so DATA202, DATA206 etc. exist.
export const COURSE_NUMBERS = [101, 102, 110, 202, 204, 206, 301, 303, 305, 401, 404, 406];

// number -> the number it needs first (prd.md R10.3)
export const PREREQ_OF: Record<number, number> = { 202: 101, 204: 102, 206: 110, 301: 202, 303: 204, 305: 206, 401: 301, 404: 303, 406: 305 };

// Titles for indexes 10 and 11 (level 3 and 4) come from the discipline name.
export const levelOf = (n: number) => Math.floor(n / 100);

export const KCCS_TITLES = [
  "Critical Thinking and Reasoning", "Academic Writing", "Quantitative Reasoning", "Indian Civilisation and Thought",
  "Environment and Sustainability", "Ethics and Society", "Data and Society", "Art and Aesthetics",
  "Scientific Method", "Communication Skills", "Global Perspectives", "Leadership and Collaboration",
];

// Pairs that get a second (cross-listed) code in another discipline. [code, cross code]
export const CROSS_LISTED: [string, string][] = [
  ["DATA206", "COMP213"], ["DATA204", "MATH214"], ["ECON204", "MATH221"], ["ECON206", "BUSI232"],
  ["PSYC206", "BIOL231"], ["ENVS206", "EART224"], ["POIR206", "GLOB218"], ["SOAN206", "HIST226"],
  ["COMP206", "MATH230"], ["BUSI204", "ECON242"], ["PHYS206", "CHEM238"], ["LITC204", "PHIL222"],
];

export const CONCENTRATIONS = [
  "Public Policy", "Entrepreneurship", "Digital Humanities", "Sustainability", "Design Thinking", "Data Journalism",
];

// Rooms. Some subjects get their own labs; the rest share classrooms.
export const GENERIC_ROOMS = [
  ...["A", "B", "C", "D", "E", "F"].flatMap((l) => [`NAB-1${l}`, `NAB-2${l}`, `JSW-1${l}`, `JSW-2${l}`]),
  "NAB-3A", "NAB-3B", "JSW-3A", "JSW-3B",
];
export const LAB_ROOMS: Record<string, string[]> = {
  DATA: ["Data Science Lab", "Data Science Lab 2"],
  COMP: ["Computer Lab 1", "Computer Lab 2", "Computer Lab 3"],
  PHYS: ["Physics Lab"],
  CHEM: ["Chemistry Lab"],
  BIOL: ["Biology Lab"],
  ARTS: ["Studio 1", "Studio 2"],
  EART: ["Geology Lab"],
};

// Five teaching blocks a day, Monday to Friday.
export const BLOCKS = [
  ["09:00", "10:30"], ["10:45", "12:15"], ["13:30", "15:00"], ["15:15", "16:45"], ["17:00", "18:30"],
];
// Two meetings a week on these day pairs (1 = Monday).
export const DAY_PAIRS: [number, number][] = [[1, 4], [2, 5], [1, 3], [3, 5], [2, 4], [1, 5]];
