import type { SeedPhase } from "../types";

/**
 * 200-300 level, ending in the 2nd MB (Part I Professional Examination):
 * 200L takes the limbs, thorax, histology, embryology, cell, blood, heart and
 * lungs, and the basics of biochemistry; 300L the rest (owner, 2026-11-11).
 *
 * Anatomy, Physiology and Medical Biochemistry, each examined by written
 * paper, practical/OSPE and oral.
 */
export const preclinical: SeedPhase = {
  slug: "preclinical",
  name: "Preclinical Sciences",
  exam: "second_mb",
  levels: [200, 300],
  description:
    "Anatomy, Physiology and Biochemistry — the 2nd MB subjects, each examined by theory, practical and viva voce.",
  courses: [
    {
      slug: "anatomy",
      name: "Human Anatomy",
      description:
        "Gross anatomy, histology, embryology and neuroanatomy. Heavily examined by specimen and slide identification in the OSPE.",
      topics: [
        {
          slug: "upper-limb",
          levels: [200],
          name: "Upper Limb",
          objectives: [
            "Describe the bones of the pectoral girdle, arm, forearm and hand and identify their surface landmarks",
            "Trace the roots, trunks, divisions, cords and terminal branches of the brachial plexus",
            "Predict the motor and sensory deficit resulting from injury to the axillary, radial, median or ulnar nerve",
            "Describe the boundaries and contents of the axilla and the cubital fossa",
            "Explain the arterial supply and venous drainage of the upper limb and the sites used for venepuncture",
          ],
        },
        {
          slug: "lower-limb",
          levels: [200],
          name: "Lower Limb",
          objectives: [
            "Describe the bones and joints of the hip, knee, ankle and foot",
            "Outline the lumbosacral plexus and the distribution of the femoral, obturator and sciatic nerves",
            "Describe the femoral triangle, adductor canal and popliteal fossa with their contents",
            "Explain the arches of the foot and the structures maintaining them",
            "Relate the course of the great and small saphenous veins to varicose vein surgery",
          ],
        },
        {
          slug: "thorax",
          levels: [200],
          name: "Thorax",
          objectives: [
            "Describe the thoracic cage, intercostal spaces and the mechanics of respiration",
            "Describe the external and internal features of the heart, its chambers, valves and conducting system",
            "Trace the coronary arteries and relate their territories to the pattern of myocardial infarction",
            "Describe the pleura, lungs and bronchopulmonary segments and their clinical significance",
            "Outline the contents and subdivisions of the mediastinum",
          ],
        },
        {
          slug: "abdomen-pelvis",
          levels: [300],
          name: "Abdomen and Pelvis",
          objectives: [
            "Describe the layers of the anterior abdominal wall and the inguinal canal",
            "Explain the anatomical basis of direct, indirect and femoral hernias",
            "Describe the peritoneum, its reflections, and the boundaries of the lesser sac",
            "Outline the blood supply of the gastrointestinal tract by embryological gut division",
            "Describe the pelvic floor, perineum and the anatomy of the pelvic organs in both sexes",
          ],
        },
        {
          slug: "head-neck",
          levels: [300],
          name: "Head and Neck",
          objectives: [
            "Describe the triangles of the neck and their contents",
            "Trace the twelve cranial nerves from origin to distribution and state the deficit produced by each lesion",
            "Describe the anatomy of the thyroid and parathyroid glands and the nerves at risk in thyroidectomy",
            "Outline the arterial supply of the head and neck and the circle of Willis",
            "Describe the fascial spaces of the neck and their role in the spread of infection",
          ],
        },
        {
          slug: "neuroanatomy",
          levels: [300],
          name: "Neuroanatomy",
          objectives: [
            "Describe the gross organisation of the cerebrum, cerebellum, brainstem and spinal cord",
            "Trace the corticospinal, spinothalamic and dorsal column pathways and localise a lesion from a deficit",
            "Describe the ventricular system and the circulation of cerebrospinal fluid",
            "Explain the blood supply of the brain and the territories of the cerebral arteries",
            "Distinguish upper from lower motor neurone lesions on anatomical grounds",
          ],
        },
        {
          slug: "histology",
          levels: [200],
          name: "General and Systemic Histology",
          description:
            "Slide identification is a standing OSPE station — recognition matters as much as description.",
          objectives: [
            "Identify the four basic tissue types and their subtypes under the light microscope",
            "Describe the histological structure of the major organs of each system",
            "Relate histological appearance to organ function and to common pathological change",
            "State the principles of tissue fixation, processing and routine staining",
          ],
        },
        {
          slug: "embryology",
          levels: [200],
          name: "Embryology",
          objectives: [
            "Sequence the events of fertilisation, implantation and gastrulation",
            "Describe the derivatives of the three germ layers",
            "Explain the development of the heart, gut, kidney and neural tube",
            "Relate common congenital anomalies to the developmental event that failed",
            "Describe the development and functions of the placenta and fetal membranes",
          ],
        },
      ],
    },
    {
      slug: "physiology",
      name: "Human Physiology",
      topics: [
        {
          slug: "cell-physiology",
          levels: [200],
          name: "Cell and Membrane Physiology",
          objectives: [
            "Explain membrane transport mechanisms and their energy requirements",
            "Derive the resting membrane potential and explain the ionic basis of the action potential",
            "Describe synaptic transmission and neuromuscular junction physiology",
            "Explain the mechanisms of skeletal, cardiac and smooth muscle contraction",
          ],
        },
        {
          slug: "cardiovascular-physiology",
          levels: [200],
          name: "Cardiovascular Physiology",
          objectives: [
            "Describe the cardiac cycle and correlate it with the ECG, heart sounds and pressure-volume loop",
            "Explain the determinants of cardiac output, preload, afterload and contractility",
            "Describe the short- and long-term mechanisms of blood pressure regulation",
            "Explain the regulation of regional circulations, including coronary and cerebral blood flow",
            "Describe the physiological responses to haemorrhage and to exercise",
          ],
        },
        {
          slug: "respiratory-physiology",
          levels: [200],
          name: "Respiratory Physiology",
          objectives: [
            "Define the lung volumes and capacities and interpret a spirometry trace",
            "Explain ventilation-perfusion matching and the consequences of mismatch",
            "Describe oxygen and carbon dioxide transport and interpret the oxyhaemoglobin dissociation curve",
            "Explain the neural and chemical control of ventilation",
            "Interpret an arterial blood gas and classify the acid-base disturbance",
          ],
        },
        {
          slug: "renal-physiology",
          levels: [300],
          name: "Renal Physiology",
          objectives: [
            "Describe glomerular filtration and the factors determining GFR",
            "Explain tubular reabsorption and secretion segment by segment along the nephron",
            "Describe the countercurrent mechanism and the production of concentrated urine",
            "Explain renal handling of sodium, potassium, water and hydrogen ions",
            "Describe the renin-angiotensin-aldosterone system and its role in volume regulation",
          ],
        },
        {
          slug: "gastrointestinal-physiology",
          levels: [300],
          name: "Gastrointestinal Physiology",
          objectives: [
            "Describe gastrointestinal motility and its neural and hormonal control",
            "Explain the secretion and regulation of saliva, gastric juice, bile and pancreatic juice",
            "Describe the digestion and absorption of carbohydrates, proteins and fats",
            "Outline the functions of the liver and the enterohepatic circulation",
          ],
        },
        {
          slug: "endocrine-physiology",
          levels: [300],
          name: "Endocrine and Reproductive Physiology",
          objectives: [
            "Describe hormone classes, receptor mechanisms and feedback control",
            "Explain the hypothalamic-pituitary axis and the actions of its target hormones",
            "Describe the regulation of blood glucose by insulin and glucagon",
            "Explain thyroid, adrenal and calcium-regulating hormone physiology",
            "Describe the menstrual cycle, spermatogenesis and the endocrinology of pregnancy and lactation",
          ],
        },
        {
          slug: "blood-physiology",
          levels: [200],
          name: "Blood and Body Fluids",
          objectives: [
            "Describe haemopoiesis and the life cycle of the erythrocyte",
            "Explain haemostasis, the coagulation cascade and fibrinolysis",
            "Describe the ABO and Rhesus systems and the principles of safe transfusion",
            "Explain the composition and regulation of body fluid compartments",
          ],
        },
        {
          slug: "neurophysiology",
          levels: [300],
          name: "Neurophysiology",
          objectives: [
            "Describe the physiology of the somatosensory, visual, auditory and vestibular systems",
            "Explain motor control by the cortex, basal ganglia and cerebellum",
            "Describe autonomic nervous system organisation and function",
            "Explain the physiology of sleep, memory and the EEG",
          ],
        },
      ],
    },
    {
      slug: "biochemistry",
      name: "Medical Biochemistry",
      topics: [
        {
          slug: "biomolecules",
          levels: [200],
          name: "Structure of Biomolecules",
          objectives: [
            "Classify carbohydrates, lipids, amino acids and nucleotides and describe their structures",
            "Describe the levels of protein structure and the forces stabilising each",
            "Explain the structure-function relationship in haemoglobin and its variants",
          ],
        },
        {
          slug: "enzymes",
          levels: [200],
          name: "Enzymes and Enzyme Kinetics",
          objectives: [
            "Explain enzyme catalysis, specificity and the role of cofactors and coenzymes",
            "Derive and interpret Michaelis-Menten and Lineweaver-Burk plots",
            "Distinguish competitive, non-competitive and uncompetitive inhibition with drug examples",
            "State the diagnostic value of serum enzymes in disease",
          ],
        },
        {
          slug: "carbohydrate-metabolism",
          levels: [200],
          name: "Carbohydrate Metabolism",
          objectives: [
            "Outline glycolysis, the citric acid cycle and gluconeogenesis with their regulatory steps",
            "Describe glycogen metabolism and the glycogen storage diseases",
            "Explain the pentose phosphate pathway and the consequences of G6PD deficiency",
            "Describe the hormonal integration of blood glucose regulation",
          ],
        },
        {
          slug: "lipid-metabolism",
          levels: [300],
          name: "Lipid Metabolism",
          objectives: [
            "Describe fatty acid oxidation and synthesis and their regulation",
            "Explain ketone body formation and its role in starvation and diabetic ketoacidosis",
            "Describe cholesterol synthesis, lipoprotein classes and their transport functions",
            "Relate dyslipidaemia to atherosclerosis and to the mechanism of statins",
          ],
        },
        {
          slug: "protein-metabolism",
          levels: [300],
          name: "Amino Acid and Protein Metabolism",
          objectives: [
            "Describe transamination, deamination and the urea cycle",
            "Explain the fate of the carbon skeletons of amino acids",
            "Relate inborn errors such as phenylketonuria to the enzyme defect involved",
          ],
        },
        {
          slug: "molecular-biology",
          levels: [300],
          name: "Molecular Biology",
          objectives: [
            "Describe DNA replication, transcription and translation",
            "Explain the regulation of gene expression in eukaryotes",
            "Describe the principles and clinical applications of PCR, electrophoresis and DNA sequencing",
            "Explain the molecular basis of mutation and its consequences",
          ],
        },
        {
          slug: "nutrition-biochemistry",
          levels: [200],
          name: "Nutrition and Vitamins",
          objectives: [
            "State the sources, functions and deficiency states of the fat- and water-soluble vitamins",
            "Describe the biochemical role of the essential trace elements",
            "Explain the biochemical changes of protein-energy malnutrition",
            "Calculate energy requirements and describe the metabolic response to starvation",
          ],
        },
      ],
    },
  ],
};
