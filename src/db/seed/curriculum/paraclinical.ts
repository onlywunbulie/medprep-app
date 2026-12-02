import type { SeedPhase } from "../types";

/**
 * 400 level, ending in the 3rd MB (Part II Professional Examination):
 * Pathology, Pharmacology, Microbiology, Parasitology, Chemical Pathology
 * and Haematology.
 */
export const paraclinical: SeedPhase = {
  slug: "paraclinical",
  name: "Paraclinical Sciences",
  exam: "third_mb",
  levels: [400],
  description:
    "Pathology, Pharmacology, Microbiology, Parasitology, Chemical Pathology and Haematology — the 3rd MB subjects that bridge basic science and the wards.",
  courses: [
    {
      slug: "pathology",
      name: "Pathology",
      shortName: "Path",
      description:
        "General pathology and systemic morbid anatomy, examined with written papers plus a heavy specimen and slide component.",
      topics: [
        {
          slug: "cell-injury",
          name: "Cell Injury, Adaptation and Death",
          objectives: [
            "Describe the causes and mechanisms of reversible and irreversible cell injury",
            "Distinguish the morphological types of necrosis and state where each is typically found",
            "Compare necrosis with apoptosis in mechanism and morphology",
            "Describe cellular adaptations: hypertrophy, hyperplasia, atrophy and metaplasia",
            "Explain intracellular accumulations and pathological calcification",
          ],
        },
        {
          slug: "inflammation-repair",
          name: "Inflammation and Repair",
          objectives: [
            "Describe the vascular and cellular events of acute inflammation and their chemical mediators",
            "Distinguish acute from chronic inflammation and describe granuloma formation",
            "Outline the sequence of wound healing by first and second intention",
            "Explain the factors that impair healing and the complications of abnormal repair",
          ],
        },
        {
          slug: "haemodynamic-disorders",
          name: "Haemodynamic Disorders",
          objectives: [
            "Define and distinguish oedema, hyperaemia, congestion, haemorrhage, thrombosis and embolism",
            "Explain Virchow's triad and the fate of a thrombus",
            "Describe the types of shock, their pathogenesis and their morphological consequences",
            "Describe infarction and the factors determining its extent and appearance",
          ],
        },
        {
          slug: "neoplasia",
          name: "Neoplasia",
          objectives: [
            "Define neoplasia and state the criteria distinguishing benign from malignant tumours",
            "Apply the nomenclature of tumours to the major tissue types",
            "Explain carcinogenesis, oncogenes, tumour suppressor genes and the role of viruses",
            "Describe routes of tumour spread, grading, staging and paraneoplastic syndromes",
            "State the pattern of common malignancies in Nigeria and the screening available for them",
          ],
        },
        {
          slug: "immunopathology",
          name: "Immunopathology",
          objectives: [
            "Classify and describe the four hypersensitivity reactions with clinical examples",
            "Explain the mechanisms of autoimmunity and describe the major autoimmune diseases",
            "Describe primary and secondary immunodeficiency, including HIV/AIDS",
            "Explain transplant rejection and the basis of immunosuppression",
          ],
        },
        {
          slug: "systemic-pathology",
          name: "Systemic Pathology",
          objectives: [
            "Describe the pathology of atherosclerosis, hypertension and ischaemic heart disease",
            "Describe the pathology of the common respiratory, gastrointestinal and hepatic diseases",
            "Describe glomerular and tubulointerstitial renal disease",
            "Describe the pathology of the endocrine glands, breast and female genital tract",
            "Describe the pathology of the central nervous system and the musculoskeletal system",
          ],
        },
      ],
    },
    {
      slug: "pharmacology",
      name: "Pharmacology and Therapeutics",
      shortName: "Pharm",
      topics: [
        {
          slug: "general-pharmacology",
          name: "General Pharmacology",
          objectives: [
            "Describe drug absorption, distribution, metabolism and excretion",
            "Calculate and interpret bioavailability, volume of distribution, clearance and half-life",
            "Explain receptor theory, agonism, antagonism and the dose-response relationship",
            "Describe the therapeutic index and the principles of dose adjustment in renal and hepatic impairment",
            "Explain the mechanisms of drug interactions and adverse drug reactions",
          ],
        },
        {
          slug: "autonomic-pharmacology",
          name: "Autonomic Pharmacology",
          objectives: [
            "Classify cholinergic and adrenergic receptors and state their effector responses",
            "Describe the actions and clinical uses of cholinomimetics and anticholinergics",
            "Describe adrenergic agonists and antagonists and their therapeutic applications",
            "Explain the management of organophosphate poisoning",
          ],
        },
        {
          slug: "cardiovascular-drugs",
          name: "Cardiovascular Drugs",
          objectives: [
            "Classify antihypertensive drugs by mechanism and justify first-line choice in the Nigerian setting",
            "Describe the drugs used in heart failure and their effect on mortality",
            "Explain the pharmacology of antianginal and antiarrhythmic agents",
            "Describe anticoagulants, antiplatelets and thrombolytics with their monitoring and reversal",
            "Describe the lipid-lowering drugs and their adverse effects",
          ],
        },
        {
          slug: "antimicrobial-drugs",
          name: "Antimicrobial Chemotherapy",
          objectives: [
            "Classify antibacterial agents by mechanism and spectrum",
            "Explain the mechanisms of antimicrobial resistance and the principles of antibiotic stewardship",
            "Describe the antitubercular regimens and the adverse effects of each agent",
            "Describe antimalarial drugs and justify current Nigerian national treatment policy",
            "Outline antifungal, antiviral and antiretroviral pharmacology",
          ],
        },
        {
          slug: "cns-drugs",
          name: "Central Nervous System Drugs",
          objectives: [
            "Describe the pharmacology of general and local anaesthetics",
            "Classify analgesics and explain opioid pharmacology, tolerance and dependence",
            "Describe antiepileptic drugs and their selection by seizure type",
            "Describe antipsychotics, antidepressants and anxiolytics with their adverse effect profiles",
            "Explain the pharmacology of drugs used in Parkinson's disease",
          ],
        },
        {
          slug: "endocrine-drugs",
          name: "Endocrine and Metabolic Drugs",
          objectives: [
            "Describe insulin preparations and oral hypoglycaemic agents",
            "Explain corticosteroid pharmacology and the consequences of long-term use",
            "Describe thyroid and antithyroid drugs",
            "Outline the pharmacology of drugs acting on the reproductive system, including contraceptives and oxytocics",
          ],
        },
        {
          slug: "toxicology",
          name: "Toxicology and Poisoning",
          objectives: [
            "Describe the general principles of managing the poisoned patient",
            "State the specific antidotes for the common poisonings encountered in Nigeria",
            "Describe the clinical features and management of paracetamol, organophosphate and kerosene poisoning",
            "Explain the management of snake bite envenomation",
          ],
        },
      ],
    },
    {
      slug: "microbiology",
      name: "Medical Microbiology and Immunology",
      shortName: "Micro",
      topics: [
        {
          slug: "general-microbiology",
          name: "General Microbiology",
          objectives: [
            "Describe bacterial structure, growth and classification",
            "Explain the principles of sterilisation, disinfection and asepsis",
            "Describe specimen collection, culture, staining and sensitivity testing",
            "Explain the principles of infection prevention and control in a hospital setting",
          ],
        },
        {
          slug: "bacteriology",
          name: "Systematic Bacteriology",
          objectives: [
            "Describe the medically important Gram-positive and Gram-negative bacteria and the diseases they cause",
            "Describe the laboratory diagnosis and treatment of tuberculosis",
            "Describe the pathogenesis and diagnosis of typhoid fever",
            "Outline the bacteriology of meningitis, including the Nigerian meningitis belt epidemiology",
          ],
        },
        {
          slug: "virology",
          name: "Virology",
          objectives: [
            "Describe virus structure, replication and classification",
            "Describe the virology, transmission and laboratory diagnosis of HIV and the hepatitis viruses",
            "Describe the viral haemorrhagic fevers of West Africa, particularly Lassa fever",
            "Explain the principles of antiviral therapy and vaccination",
          ],
        },
        {
          slug: "mycology",
          name: "Medical Mycology",
          objectives: [
            "Classify medically important fungi and describe their laboratory identification",
            "Describe superficial, subcutaneous and systemic mycoses",
            "Explain the significance of opportunistic fungal infection in immunosuppression",
          ],
        },
        {
          slug: "immunology",
          name: "Immunology",
          objectives: [
            "Distinguish innate from adaptive immunity and describe the cells of each",
            "Describe antibody structure, classes and effector functions",
            "Explain antigen presentation, the MHC and T-cell activation",
            "Describe the complement system and its pathways",
            "Explain the principles of vaccination and the immunological basis of the immunisation schedule",
          ],
        },
      ],
    },
    {
      slug: "parasitology",
      name: "Medical Parasitology",
      description:
        "Disproportionately weighted in West African curricula and examinations — the parasites here are the ones she will see on the wards.",
      topics: [
        {
          slug: "protozoology",
          name: "Medical Protozoology",
          objectives: [
            "Describe the life cycle of Plasmodium species and relate each stage to clinical presentation and drug action",
            "Describe the laboratory diagnosis of malaria by microscopy and rapid diagnostic test",
            "Describe amoebiasis, giardiasis and trichomoniasis with their diagnosis and treatment",
            "Describe African trypanosomiasis and leishmaniasis",
          ],
        },
        {
          slug: "helminthology",
          name: "Medical Helminthology",
          objectives: [
            "Describe the life cycles of the soil-transmitted helminths and their control",
            "Describe schistosomiasis, its pathology, diagnosis and treatment",
            "Describe onchocerciasis and lymphatic filariasis and the national control programmes for each",
            "Describe the cestode infections including taeniasis and cysticercosis",
          ],
        },
      ],
    },
    {
      slug: "chemical-pathology",
      name: "Chemical Pathology",
      shortName: "Chem Path",
      topics: [
        {
          slug: "fluid-electrolytes",
          name: "Fluid, Electrolyte and Acid-Base Disorders",
          objectives: [
            "Interpret serum sodium, potassium, chloride and bicarbonate results",
            "Classify and interpret acid-base disorders using arterial blood gases and the anion gap",
            "Describe the causes and management of hyponatraemia and hyperkalaemia",
          ],
        },
        {
          slug: "renal-liver-function",
          name: "Renal and Liver Function Tests",
          objectives: [
            "Interpret urea, creatinine and estimated GFR in the assessment of renal function",
            "Interpret a liver function panel and distinguish hepatocellular from cholestatic patterns",
            "Explain the biochemical classification of jaundice",
          ],
        },
        {
          slug: "metabolic-chemistry",
          name: "Metabolic and Endocrine Chemistry",
          objectives: [
            "Describe the biochemical diagnosis and monitoring of diabetes mellitus",
            "Interpret thyroid function tests and adrenal function tests",
            "Describe calcium, phosphate and magnesium disorders and their biochemical markers",
            "Interpret a lipid profile and describe the biochemical assessment of cardiovascular risk",
          ],
        },
      ],
    },
    {
      slug: "haematology",
      name: "Haematology and Blood Transfusion",
      shortName: "Haem",
      topics: [
        {
          slug: "anaemias",
          name: "The Anaemias",
          objectives: [
            "Classify anaemia morphologically and by mechanism",
            "Describe the diagnosis and management of iron deficiency, megaloblastic and anaemia of chronic disease",
            "Describe the haemolytic anaemias and the laboratory features of haemolysis",
            "Interpret a full blood count and a peripheral blood film",
          ],
        },
        {
          slug: "haemoglobinopathies",
          name: "Haemoglobinopathies",
          description:
            "Sickle cell disease is among the highest-yield topics in Nigerian medical examinations.",
          objectives: [
            "Describe the molecular basis and inheritance of sickle cell disease and the thalassaemias",
            "Describe the pathophysiology of vaso-occlusion and the types of sickle cell crisis",
            "Outline the laboratory diagnosis by electrophoresis and by newborn screening",
            "Describe the comprehensive management of sickle cell disease including hydroxyurea and prophylaxis",
          ],
        },
        {
          slug: "haemostasis-disorders",
          name: "Disorders of Haemostasis",
          objectives: [
            "Interpret prothrombin time, activated partial thromboplastin time and platelet count",
            "Describe the inherited bleeding disorders, particularly haemophilia and von Willebrand disease",
            "Describe disseminated intravascular coagulation and its precipitants",
            "Describe thrombophilia and the principles of anticoagulation",
          ],
        },
        {
          slug: "haematological-malignancies",
          name: "Haematological Malignancies",
          objectives: [
            "Classify the leukaemias and describe their clinical and laboratory features",
            "Describe Hodgkin and non-Hodgkin lymphoma, including Burkitt lymphoma in West Africa",
            "Outline the features and complications of multiple myeloma",
          ],
        },
        {
          slug: "blood-transfusion",
          name: "Blood Transfusion",
          objectives: [
            "Describe blood group systems, grouping and cross-matching",
            "Describe blood components and their clinical indications",
            "Recognise and manage the acute and delayed transfusion reactions",
            "Explain donor selection and transfusion-transmissible infection screening in Nigeria",
          ],
        },
      ],
    },
  ],
};
