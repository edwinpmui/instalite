import tf from '@tensorflow/tfjs-node';
import faceapi from '@vladmandic/face-api';

/**
 * Helper function, converts "descriptor" Int32Array to JavaScript array
 * @param {Int32Array} array 
 * @returns JavaScript array
 */
const getArray = (array) => {
    var ret = [];
    for (var i = 0; i < array.length; i++) {
        ret.push(array[i]);
    }
    return ret;
}

class FaceEmbed {
    constructor() {
        this.faceapi = faceapi;
        this.tf = tf;
        this.faceapi.env.monkeyPatch({ tf });
    }

    async loadModel() {
        console.log("Initializing FaceAPI...");

        await tf.ready();
        await faceapi.nets.ssdMobilenetv1.loadFromDisk('models');
        this.optionsSSDMobileNet = new faceapi.SsdMobilenetv1Options({ minConfidence: 0.5, maxResults: 1 });
        await this.faceapi.nets.faceLandmark68Net.loadFromDisk('models');
        return this.faceapi.nets.faceRecognitionNet.loadFromDisk('models');

    }

    /**
     * Compute the face embeddings within an image buffer
     * 
     * @param {*} buffer
     * @returns List of detected faces' embeddings
     */
    async getEmbeddingsFromBuffer(buffer) {
        const tensor = tf.node.decodeImage(buffer, 3);

        const faces = await faceapi.detectAllFaces(tensor, this.optionsSSDMobileNet)
            .withFaceLandmarks()
            .withFaceDescriptors();
        tf.dispose(tensor);

        // For each face, get the descriptor and convert to a standard array
        return faces.map((face) => getArray(face.descriptor));
    };
}

export default FaceEmbed;
