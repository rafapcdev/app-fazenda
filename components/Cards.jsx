import React from "react";
import { View, Text, TouchableOpacity, FlatList } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { appStyles, cardStyles } from "@/styles/app";
import { openWhatsApp, sendEmail, formatFieldLabel, formatDisplayValue } from "../functions/app";
import CustomButton from "./CustomButton";
import { useRouter } from "expo-router";

const CardItem = React.memo(function CardItem({
    item,
    icons,
    leftIcons,
    onEdit,
    onDelete,
    onCardPress,
    renderKeys,
    buttonInseminacao,
    onPressInseminacao,
}) {
    const content = (
        <>
            {icons && (
                <View style={cardStyles.cardIcons}>
                    {leftIcons && (
                        <View style={cardStyles.cardIconsGroup}>
                            <Ionicons
                                name="logo-whatsapp"
                                style={cardStyles.cardWhatsappIcon}
                                onPress={() => openWhatsApp(item.telefone)}
                            />
                            <Ionicons
                                name="mail-outline"
                                style={cardStyles.cardEmailIcon}
                                onPress={() => sendEmail(item.email)}
                            />
                        </View>
                    )}

                    <View style={[cardStyles.cardIconsGroup, !leftIcons && { marginLeft: "auto" }]}>
                        {onEdit && (
                            <Ionicons
                                name="pencil-outline"
                                style={cardStyles.cardEditIcon}
                                onPress={() => onEdit(item)}
                            />
                        )}
                        {onDelete && (
                            <Ionicons
                                name="trash-outline"
                                style={cardStyles.cardDeletIcon}
                                onPress={() => onDelete(item.id)}
                            />
                        )}
                    </View>
                </View>
            )}

            {renderKeys ? (
                <>
                    {renderKeys.map((key) => {
                        const val = item[key];
                        if (val === undefined || val === null || val === "") return null;

                        if (key === "title") {
                            return (
                                <View style={cardStyles.cardTitle} key={key}>
                                    <Text style={cardStyles.cardTitleText}>{val}</Text>
                                </View>
                            );
                        }

                        return (
                            <Text style={cardStyles.cardText} key={key}>
                                <Text style={{ fontWeight: "bold" }}>{formatFieldLabel(key)}: </Text>
                                <Text>{formatDisplayValue(key, val)}</Text>
                            </Text>
                        );
                    })}
                </>
            ) : (
                <>
                    {Object.entries(item).map(([key, val], index) => {
                        if (["farmId", "id"].includes(key)) return null;
                        if (val === undefined || val === null || val === "") return null;

                        if (key === "title") {
                            return (
                                <View style={cardStyles.cardTitle} key={`${key}-${index}`}>
                                    <Text style={cardStyles.cardTitleText}>{val}</Text>
                                </View>
                            );
                        }
                        return (
                            <Text style={cardStyles.cardText} key={`${key}-${index}`}>
                                <Text style={{ fontWeight: "bold" }}>{formatFieldLabel(key)}: </Text>
                                <Text>{formatDisplayValue(key, val)}</Text>
                            </Text>
                        );
                    })}
                </>
            )}

            {buttonInseminacao && item.sexo !== "M" ? (
                <CustomButton
                    buttonText={"Reprodução / Cobertura >"}
                    customButtonStyle={appStyles.customButtonStyleSubmit}
                    customTouchableStyle={appStyles.customTouchableStyleSubmit}
                    onPress={() => onPressInseminacao(item.id)}
                />
            ) : null}
        </>
    );

    if (onCardPress) {
        return (
            <TouchableOpacity style={cardStyles.card} onPress={() => onCardPress(item.id)}>
                {content}
            </TouchableOpacity>
        );
    }

    return <View style={cardStyles.card}>{content}</View>;
});

export default function Cards({
    data,
    icons,
    leftIcons,
    onEdit,
    onDelete,
    onCardPress,
    renderKeys,
    buttonInseminacao,
}) {
    const router = useRouter();

    return (
        <FlatList
            data={data}
            keyExtractor={(item, index) => (item?.id ? item.id.toString() : index.toString())}
            renderItem={({ item }) => (
                <CardItem
                    item={item}
                    icons={icons}
                    leftIcons={leftIcons}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    onCardPress={onCardPress}
                    renderKeys={renderKeys}
                    buttonInseminacao={buttonInseminacao}
                    onPressInseminacao={(id) => router.push(`/inseminacao/${id}`)}
                />
            )}
            ListEmptyComponent={() => (
                <View style={{ padding: 20, alignItems: "center" }}>
                    <Text style={{ color: "#555", fontSize: 16 }}>Nenhum registro disponível</Text>
                </View>
            )}
        />
    );
}
