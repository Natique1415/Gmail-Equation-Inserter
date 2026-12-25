export const SYMBOL_GROUPS = [
    {
        id: 'greek', label: 'Greek', icon: 'αβ',
        symbols: [
            { d: 'α', l: '\\alpha' }, { d: 'β', l: '\\beta' }, { d: 'γ', l: '\\gamma' },
            { d: 'δ', l: '\\delta' }, { d: 'ε', l: '\\epsilon' }, { d: 'ζ', l: '\\zeta' },
            { d: 'η', l: '\\eta' }, { d: 'θ', l: '\\theta' }, { d: 'ι', l: '\\iota' },
            { d: 'κ', l: '\\kappa' }, { d: 'λ', l: '\\lambda' }, { d: 'μ', l: '\\mu' },
            { d: 'ν', l: '\\nu' }, { d: 'ξ', l: '\\xi' }, { d: 'π', l: '\\pi' },
            { d: 'ρ', l: '\\rho' }, { d: 'σ', l: '\\sigma' }, { d: 'τ', l: '\\tau' },
            { d: 'υ', l: '\\upsilon' }, { d: 'φ', l: '\\phi' }, { d: 'χ', l: '\\chi' },
            { d: 'ψ', l: '\\psi' }, { d: 'ω', l: '\\omega' },
            { d: 'Γ', l: '\\Gamma' }, { d: 'Δ', l: '\\Delta' }, { d: 'Θ', l: '\\Theta' },
            { d: 'Λ', l: '\\Lambda' }, { d: 'Ξ', l: '\\Xi' }, { d: 'Π', l: '\\Pi' },
            { d: 'Σ', l: '\\Sigma' }, { d: 'Φ', l: '\\Phi' }, { d: 'Ψ', l: '\\Psi' },
            { d: 'Ω', l: '\\Omega' },
        ],
    },
    {
        id: 'ops', label: 'Operations', icon: '×÷',
        symbols: [
            { d: '×', l: '\\times' }, { d: '÷', l: '\\div' }, { d: '±', l: '\\pm' },
            { d: '∓', l: '\\mp' }, { d: '·', l: '\\cdot' }, { d: '∘', l: '\\circ' },
            { d: '∗', l: '\\ast' }, { d: '⊕', l: '\\oplus' }, { d: '⊗', l: '\\otimes' },
            { d: '⊙', l: '\\odot' }, { d: '∧', l: '\\wedge' }, { d: '∨', l: '\\vee' },
            { d: '∩', l: '\\cap' }, { d: '∪', l: '\\cup' }, { d: '△', l: '\\triangle' },
        ],
    },
    {
        id: 'rel', label: 'Relations', icon: '≤≥',
        symbols: [
            { d: '=', l: '=' }, { d: '≠', l: '\\neq' }, { d: '≡', l: '\\equiv' },
            { d: '<', l: '<' }, { d: '>', l: '>' }, { d: '≤', l: '\\leq' },
            { d: '≥', l: '\\geq' }, { d: '≪', l: '\\ll' }, { d: '≫', l: '\\gg' },
            { d: '≈', l: '\\approx' }, { d: '∼', l: '\\sim' }, { d: '≅', l: '\\cong' },
            { d: '∝', l: '\\propto' }, { d: '⊂', l: '\\subset' }, { d: '⊃', l: '\\supset' },
            { d: '⊆', l: '\\subseteq' }, { d: '∈', l: '\\in' }, { d: '∉', l: '\\notin' },
            { d: '⊥', l: '\\perp' }, { d: '∥', l: '\\parallel' },
        ],
    },
    {
        id: 'arrows', label: 'Arrows', icon: '→⇒',
        symbols: [
            { d: '→', l: '\\to' }, { d: '←', l: '\\leftarrow' }, { d: '↔', l: '\\leftrightarrow' },
            { d: '↑', l: '\\uparrow' }, { d: '↓', l: '\\downarrow' }, { d: '⇒', l: '\\Rightarrow' },
            { d: '⇐', l: '\\Leftarrow' }, { d: '⇔', l: '\\Leftrightarrow' }, { d: '⇑', l: '\\Uparrow' },
            { d: '⇓', l: '\\Downarrow' }, { d: '↦', l: '\\mapsto' }, { d: '↪', l: '\\hookrightarrow' },
        ],
    },
    {
        id: 'misc', label: 'Misc', icon: '∞∂',
        symbols: [
            { d: '∞', l: '\\infty' }, { d: '∂', l: '\\partial' }, { d: '∇', l: '\\nabla' },
            { d: '∀', l: '\\forall' }, { d: '∃', l: '\\exists' }, { d: '∅', l: '\\emptyset' },
            { d: '…', l: '\\ldots' }, { d: '⋯', l: '\\cdots' }, { d: '⋮', l: '\\vdots' },
            { d: '⋱', l: '\\ddots' }, { d: '∴', l: '\\therefore' }, { d: '∵', l: '\\because' },
            { d: 'ℕ', l: '\\mathbb{N}' }, { d: 'ℤ', l: '\\mathbb{Z}' }, { d: 'ℝ', l: '\\mathbb{R}' },
            { d: 'ℂ', l: '\\mathbb{C}' }, { d: '!', l: '!' },
        ],
    },
];

// MathLive replaces #0 with the selection (or an empty box), #? with a
// new box, and #@ with the selection or the preceding base for scripts.
export const STRUCTURES = [
    { id: 'fraction', label: 'Fraction', latex: '\\frac{a}{b}', template: '\\frac{#0}{#?}' },
    { id: 'root', label: 'Square root', latex: '\\sqrt{x}', template: '\\sqrt{#0}' },
    { id: 'nth-root', label: 'nth root', latex: '\\sqrt[n]{x}', template: '\\sqrt[#?]{#0}' },
    { id: 'power', label: 'Superscript', latex: 'x^a', template: '#@^{#?}' },
    { id: 'subscript', label: 'Subscript', latex: 'x_a', template: '#@_{#?}' },
    { id: 'scripts', label: 'Sub + super', latex: 'x_a^b', template: '#@_{#?}^{#?}' },
    { id: 'sum', label: 'Sum', latex: '\\sum_{i=1}^n', template: '\\sum_{#?}^{#?} #0' },
    { id: 'product', label: 'Product', latex: '\\prod_{i=1}^n', template: '\\prod_{#?}^{#?} #0' },
    { id: 'integral', label: 'Integral', latex: '\\int_a^b', template: '\\int_{#?}^{#?} #0' },
    { id: 'double-integral', label: 'Double int.', latex: '\\iint', template: '\\iint #0' },
    { id: 'contour', label: 'Contour int.', latex: '\\oint', template: '\\oint #0' },
    { id: 'limit', label: 'Limit', latex: '\\lim_{x\\to 0}', template: '\\lim_{#?} #0' },
    {
        id: 'matrix', label: 'Matrix 2×2',
        latex: '\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}',
        template: '\\begin{pmatrix}#0 & #? \\\\ #? & #?\\end{pmatrix}',
    },
    { id: 'absolute', label: 'Abs value', latex: '\\left|x\\right|', template: '\\left|#0\\right|' },
    { id: 'overline', label: 'Overline', latex: '\\overline{x}', template: '\\overline{#0}' },
    { id: 'hat', label: 'Hat', latex: '\\hat{x}', template: '\\hat{#0}' },
    { id: 'vector', label: 'Vector', latex: '\\vec{x}', template: '\\vec{#0}' },
    {
        id: 'cases', label: 'Cases',
        latex: '\\begin{cases}x&x\\ge0\\\\-x&x<0\\end{cases}',
        template: '#0 = \\begin{cases}#? & #? \\\\ #? & #?\\end{cases}',
    },
];
