import React, { useRef, useState, useMemo, useEffect } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Stage, OrbitControls, Center, Environment, AccumulativeShadows, RandomizedLight, MeshTransmissionMaterial, Text, Capsule } from '@react-three/drei'
import { useControls, button } from 'leva'
import * as THREE from 'three'
import { createNoise3D } from 'simplex-noise'
import { saveAs } from 'file-saver'
import { Perf } from 'r3f-perf'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader'

// BlobGeometry Component with Vertex Displacement
function BlobGeometry({ material, ...props }) {
    const mesh = useRef()
    const { speed, intensity } = useControls('Blob Settings', {
        speed: { value: 0.4, min: 0, max: 2 },
        intensity: { value: 0.3, min: 0, max: 1 },
    }, { render: (get) => get('Geometry.geometryType') === 'Blob' })

    const originalPositions = useMemo(() => {
        const geo = new THREE.SphereGeometry(1, 128, 128)
        return geo.attributes.position.array
    }, [])

    useFrame(({ clock }) => {
        if (mesh.current) {
            const time = clock.getElapsedTime() * speed
            const positions = mesh.current.geometry.attributes.position
            const original = originalPositions

            for (let i = 0; i < positions.count; i++) {
                const x = original[i * 3]
                const y = original[i * 3 + 1]
                const z = original[i * 3 + 2]

                const noise = Math.sin(x * 2 + time) * Math.cos(y * 2 + time) * Math.sin(z * 2 + time)
                const normalize = 1 + noise * intensity

                positions.setXYZ(i, x * normalize, y * normalize, z * normalize)
            }
            positions.needsUpdate = true
            mesh.current.geometry.computeVertexNormals()
        }
    })

    return (
        <mesh ref={mesh} castShadow receiveShadow>
            <sphereGeometry args={[1, 128, 128]} />
            {material}
        </mesh>
    )
}

export function Scene() {
    const { gl, scene, camera } = useThree()
    const [customModel, setCustomModel] = useState(null)

    const { lightingPreset, lightingIntensity, bg, perf } = useControls('Lighting', {
        lightingPreset: {
            value: 'city',
            options: ['city', 'sunset', 'dawn', 'warehouse', 'forest', 'apartment', 'studio', 'night', 'park', 'lobby'],
        },
        lightingIntensity: { value: 1, min: 0, max: 5, step: 0.1 },
        bg: '#f0f0f0',
        perf: true
    })

    const materialProps = useControls('Material', {
        type: { value: 'Glass', options: ['Glass', 'Standard', 'Metal'] },
        color: '#ffffff',
        thickness: { value: 0.2, min: 0, max: 3, step: 0.05, render: (get) => get('Material.type') === 'Glass' },
        roughness: { value: 0, min: 0, max: 1, step: 0.1 },
        transmission: { value: 1, min: 0, max: 1, step: 0.1, render: (get) => get('Material.type') === 'Glass' },
        ior: { value: 1.5, min: 1, max: 3, step: 0.1, render: (get) => get('Material.type') === 'Glass' },
        chromaticAberration: { value: 0.06, min: 0, max: 1, render: (get) => get('Material.type') === 'Glass' },
        metalness: { value: 0, min: 0, max: 1, render: (get) => get('Material.type') !== 'Glass' },
    })

    const handleFileUpload = (e) => {
        const file = e.target.files[0]
        if (file) {
            const url = URL.createObjectURL(file)
            const loader = new GLTFLoader()
            loader.load(url, (gltf) => {
                gltf.scene.traverse((child) => {
                    if (child.isMesh) {
                        child.castShadow = true
                        child.receiveShadow = true
                    }
                })
                setCustomModel(gltf.scene)
                setGeometry({ geometryType: 'Custom' })
            })
        }
    }

    const [{ geometryType, textValue, roundedness }, setGeometry] = useControls('Geometry', () => ({
        geometryType: { value: 'Sphere', options: ['Sphere', 'Cube', 'Torus', 'Knot', 'Capsule', 'Text', 'Blob', 'Custom'] },
        textValue: { value: 'H', render: (get) => get('Geometry.geometryType') === 'Text' },
        roundedness: { value: 0.1, min: 0, max: 1, render: (get) => get('Geometry.geometryType') === 'Cube' },
        'Upload GLB': button(() => {
            const input = document.createElement('input')
            input.type = 'file'
            input.accept = '.glb,.gltf'
            input.onchange = (e) => handleFileUpload(e)
            input.click()
        })
    }))

    useControls('Export', {
        'Save PNG (4K)': button(() => {
            const originalSize = new THREE.Vector2()
            gl.getSize(originalSize)
            gl.setSize(4096, 4096)
            gl.render(scene, camera)
            gl.domElement.toBlob((blob) => {
                saveAs(blob, `asset-${Date.now()}.png`)
                gl.setSize(originalSize.x, originalSize.y)
            })
        }),
        'Copy JSX': button(() => {
            const jsx = `<MeshTransmissionMaterial 
  thickness={${materialProps.thickness}} 
  roughness={${materialProps.roughness}} 
  transmission={${materialProps.transmission}} 
  ior={${materialProps.ior}} 
  chromaticAberration={${materialProps.chromaticAberration}} 
  background={new THREE.Color('${bg}')}
/>`
            navigator.clipboard.writeText(jsx)
            alert('JSX copied to clipboard!')
        }),
        'Record Video (5s)': button(() => {
            console.log('Starting recording...')
            const stream = gl.domElement.captureStream(30)
            let mimeType = 'video/webm; codecs=vp9'
            if (!MediaRecorder.isTypeSupported(mimeType)) {
                mimeType = 'video/webm; codecs=vp8'
                if (!MediaRecorder.isTypeSupported(mimeType)) {
                    mimeType = 'video/webm'
                }
            }

            try {
                const recorder = new MediaRecorder(stream, { mimeType })
                const chunks = []

                recorder.ondataavailable = (e) => {
                    if (e.data.size > 0) {
                        chunks.push(e.data)
                        console.log('Chunk received:', e.data.size)
                    }
                }

                recorder.onstop = () => {
                    const blob = new Blob(chunks, { type: 'video/webm' })
                    const filename = `recording-${Date.now()}.webm`
                    console.log('Recording stopped. Blob size:', blob.size)

                    if (blob.size > 0) {
                        const reader = new FileReader()
                        reader.onload = () => {
                            const a = document.createElement('a')
                            a.href = reader.result
                            a.download = filename
                            a.style.display = 'none'
                            document.body.appendChild(a)
                            a.click()
                            setTimeout(() => {
                                document.body.removeChild(a)
                            }, 100)
                            alert(`✓ Video saved! (${Math.round(blob.size / 1024)} KB)\nFile: ${filename}\n\nDouble-click fix-webm-files.bat to add .webm extension!`)
                        }
                        reader.readAsDataURL(blob)
                    } else {
                        alert('Recording failed: No data captured')
                    }
                }

                recorder.start(100)
                console.log('MediaRecorder started')
                alert('Recording started... wait 5s')
                setTimeout(() => recorder.stop(), 5000)
            } catch (err) {
                console.error('Recording failed', err)
                alert('Recording failed: ' + err.message)
            }
        })
    })

    const Material = useMemo(() => {
        if (materialProps.type === 'Glass') {
            if (perf) {
                return (
                    <meshPhysicalMaterial
                        color={materialProps.color}
                        roughness={materialProps.roughness}
                        transmission={materialProps.transmission}
                        thickness={materialProps.thickness}
                        ior={materialProps.ior}
                        clearcoat={1}
                    />
                )
            }
            return (
                <MeshTransmissionMaterial
                    {...materialProps}
                    background={new THREE.Color(bg)}
                    resolution={512}
                    samples={6}
                    distortion={0.25}
                    distortionScale={0.3}
                    temporalDistortion={0.5}
                />
            )
        } else {
            return <meshStandardMaterial
                color={materialProps.color}
                roughness={materialProps.roughness}
                metalness={materialProps.type === 'Metal' ? 1 : materialProps.metalness}
            />
        }
    }, [materialProps, bg, perf])

    return (
        <>
            <color attach="background" args={[bg]} />
            {perf && <Perf position="top-left" />}
            <OrbitControls makeDefault />
            <Environment preset={lightingPreset} background blur={0.8} />

            <group position={[0, -0.5, 0]}>
                <Center top>
                    {geometryType === 'Sphere' && (
                        <mesh castShadow receiveShadow>
                            <sphereGeometry args={[1, 64, 64]} />
                            {Material}
                        </mesh>
                    )}

                    {geometryType === 'Cube' && (
                        <mesh castShadow receiveShadow>
                            <boxGeometry args={[1.5, 1.5, 1.5]} />
                            {Material}
                        </mesh>
                    )}

                    {geometryType === 'Torus' && (
                        <mesh castShadow receiveShadow>
                            <torusGeometry args={[0.8, 0.3, 64, 64]} />
                            {Material}
                        </mesh>
                    )}

                    {geometryType === 'Knot' && (
                        <mesh castShadow receiveShadow>
                            <torusKnotGeometry args={[0.6, 0.25, 128, 32]} />
                            {Material}
                        </mesh>
                    )}

                    {geometryType === 'Capsule' && (
                        <mesh castShadow receiveShadow>
                            <capsuleGeometry args={[0.5, 1.5, 4, 8]} />
                            {Material}
                        </mesh>
                    )}

                    {geometryType === 'Text' && (
                        <Text
                            font="https://fonts.gstatic.com/s/inter/v12/UcCO3FwrK3iLTeHuS_fvQtMwCp50KnMw2boKoduKmMEVuLyfAZ9hjp-Ek-_EeA.woff"
                            fontSize={2}
                            letterSpacing={-0.05}
                            lineHeight={1}
                            characters="abcdefghijklmnopqrstuvwxyz0123456789!"
                        >
                            {textValue}
                            {Material}
                        </Text>
                    )}

                    {geometryType === 'Blob' && (
                        <BlobGeometry material={Material} />
                    )}

                    {geometryType === 'Custom' && customModel && (
                        <primitive object={customModel} scale={2}>
                            {Material}
                        </primitive>
                    )}
                </Center>

                <ambientLight intensity={0.5} />
                <directionalLight position={[5, 5, 5]} intensity={1} castShadow />
            </group>
        </>
    )
}
