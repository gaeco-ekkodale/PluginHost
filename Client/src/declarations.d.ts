// Sagt TypeScript: Importe mit .png Endung sind okay
declare module '*.png' {
	const value: string
	export default value
}

// Falls du auch andere Formate brauchst:
declare module '*.jpg'
declare module '*.jpeg'
declare module '*.svg'
declare module '*.css'
